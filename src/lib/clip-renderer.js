/**
 * Clip-based frame planner and renderer.
 *
 * A clip is one part of the animation with a fixed avatar state (direction,
 * actions, gesture, items) and a length in frames. The planner turns a list
 * of clips into one imager URL and one stage position per frame. The preview
 * and the GIF export use the same frames, so the GIF is what you see.
 */

/**
 * Screen offset in pixels for one tile step per body direction (normal size).
 * Tiles are 64 x 32 px. Checked against the imager: 0 faces up-right,
 * 1 right, 2 down-right, 3 down, 4 down-left, 5 left, 6 up-left, 7 up.
 */
const TILE_STEP = {
	0: [32, -16],
	1: [64, 0],
	2: [32, 16],
	3: [0, 32],
	4: [-32, 16],
	5: [-64, 0],
	6: [-32, -16],
	7: [0, -32],
};

/**
 * @typedef Clip
 * @property {number} frames Length of the clip in frames (1 or more).
 * @property {number} body Body direction (0-7).
 * @property {number} head Head direction (0-7).
 * @property {"stand"|"walk"|"sit"|"lay"} pose Base pose. Walk, sit and lay cannot mix.
 * @property {boolean} move Move the avatar across the stage while it walks (or rolls in the Lay pose).
 * @property {number} tileFrames Frames to cross one tile when move is on.
 * @property {boolean} wave Wave one hand.
 * @property {"none"|"carry"|"drink"} hand What the hand does with the hand item.
 * @property {number} handItem Habbo hand item ID for carry or drink (see lib/hand-items.js).
 * @property {number} sign Sign id. -1 means no sign.
 * @property {string} gesture Face gesture: none, sml, sad, agr, srp, spk (talk), eyb (eyes closed).
 */

/** @returns {Clip} A new clip with default values. */
function defaultClip(over = {}) {
	return {
		frames: 16,
		body: 2,
		head: 2,
		pose: "walk",
		move: true,
		tileFrames: 4,
		wave: false,
		hand: "none",
		handItem: 1,
		sign: -1,
		gesture: "none",
		...over,
	};
}

/**
 * @typedef AvatarSource
 * @property {string} hotel Hotel domain suffix, for example "com" or "com.br".
 * @property {"user"|"figure"} mode Look up a nickname or use a figure string.
 * @property {string} value Nickname or figure string.
 * @property {"n"|"l"} size Imager size: n = normal (64x110), l = large (128x220).
 */

/**
 * Build the imager URL for one frame.
 * @param {AvatarSource} src
 * @param {Clip} clip
 * @param {number} tick Frame number inside the clip.
 * @returns {string}
 */
function imagerUrl(src, clip, tick) {
	const p = new URLSearchParams();
	if (src.mode === "figure") p.set("figure", src.value);
	else p.set("user", src.value);
	p.set("direction", clip.body);
	p.set("head_direction", clip.head);

	const actions = [];
	let cycle = 1;
	if (clip.pose === "walk") { actions.push("wlk"); cycle = 4; }
	else if (clip.pose === "sit") actions.push("sit");
	else if (clip.pose === "lay") actions.push("lay");

	// Lay hides the arms, so the imager ignores wave, items and signs.
	if (clip.pose !== "lay") {
		if (clip.wave) { actions.push("wav"); cycle = Math.max(cycle, 2); }
		// The imager takes art numbers. lib/hand-items.js maps item IDs to art.
		const art = (mode) => (typeof handItemArt === "function" ? handItemArt(clip.handItem, mode) : clip.handItem);
		if (clip.hand === "carry") actions.push(`crr=${art("carry")}`);
		else if (clip.hand === "drink") actions.push(`drk=${art("drink")}`);
		if (clip.sign >= 0) actions.push(`sig=${clip.sign}`);
	}
	if (actions.length) p.set("action", actions.join(","));

	if (clip.gesture && clip.gesture !== "none") {
		p.set("gesture", clip.gesture);
		if (clip.gesture === "spk") cycle = Math.max(cycle, 2);
	}
	// A still pose always uses frame 0, so it needs only one image.
	p.set("frame", tick % cycle);
	if (src.size === "l") p.set("size", "l");

	return `https://www.habbo.${src.hotel}/habbo-imaging/avatarimage?${p}`;
}

/**
 * @typedef PlannedFrame
 * @property {string} url Imager URL for this frame.
 * @property {number} x Stage x of the avatar image, in image pixels.
 * @property {number} y Stage y of the avatar image, in image pixels.
 * @property {number} clipIndex Index of the clip this frame belongs to.
 */

/**
 * Plan all frames for a clip list. Positions carry over from clip to clip.
 * @param {AvatarSource} src
 * @param {Clip[]} clips
 * @returns {PlannedFrame[]}
 */
function planFrames(src, clips) {
	const scale = src.size === "l" ? 2 : 1;
	/** @type {PlannedFrame[]} */
	const frames = [];
	let x = 0, y = 0;
	clips.forEach((clip, clipIndex) => {
		const [sx, sy] = TILE_STEP[clip.body] ?? [0, 0];
		// Walk moves the avatar. Lay can move too: the imager draws a lying
		// avatar the same in every direction, so a moving Lay reads as a roll.
		const moving = (clip.pose === "walk" || clip.pose === "lay") && clip.move;
		const per = Math.max(1, clip.tileFrames | 0);
		for (let t = 0; t < Math.max(1, clip.frames | 0); t++) {
			frames.push({ url: imagerUrl(src, clip, t), x, y, clipIndex });
			if (moving) {
				x += (sx * scale) / per;
				y += (sy * scale) / per;
			}
		}
	});
	return frames;
}

/** @type {Map<string, Promise<HTMLImageElement>>} */
const imageCache = new Map();

/** Most imager requests at the same time. More can make the imager refuse some. */
const IMAGE_PARALLEL = 6;

/**
 * Run an async function on each item, with at most `limit` running at once.
 * @template T
 * @param {T[]} items
 * @param {number} limit
 * @param {(item: T) => Promise<void>} fn
 * @returns {Promise<void>}
 */
async function runLimited(items, limit, fn) {
	let next = 0;
	const worker = async () => {
		while (next < items.length) await fn(items[next++]);
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

/**
 * Load one imager image with CORS, so its pixels can go into a GIF.
 * @param {string} url
 * @returns {Promise<HTMLImageElement>}
 */
function loadImage(url) {
	if (!imageCache.has(url)) {
		const p = loadImageTry(url, 0).catch((err) => {
			imageCache.delete(url);
			throw err;
		});
		imageCache.set(url, p);
	}
	return imageCache.get(url);
}

/** Time to wait for one imager answer. The imager sometimes never answers. */
const IMAGE_TIMEOUT_MS = 12000;
const IMAGE_RETRIES = 2;

/**
 * One load attempt. A timeout gets a retry with an extra "retry" query
 * value, so the browser does not wait on the same open request.
 * @param {string} url
 * @param {number} attempt 0 for the first try.
 * @returns {Promise<HTMLImageElement>}
 */
function loadImageTry(url, attempt) {
	return new Promise((resolve, reject) => {
		const img = new Image();
		img.crossOrigin = "anonymous";
		const timer = setTimeout(() => {
			img.onload = img.onerror = null;
			img.src = "";
			if (attempt < IMAGE_RETRIES) resolve(loadImageTry(url, attempt + 1));
			else reject(new Error("The Habbo imager did not answer. Try again in a moment."));
		}, IMAGE_TIMEOUT_MS);
		img.onload = () => {
			clearTimeout(timer);
			resolve(img);
		};
		img.onerror = () => {
			clearTimeout(timer);
			// The imager sometimes refuses a request when many come at once.
			// Wait a little and try again before we report an error.
			if (attempt < IMAGE_RETRIES) {
				setTimeout(() => resolve(loadImageTry(url, attempt + 1)), 700 * (attempt + 1));
			} else {
				reject(new Error("Could not load avatar image. Check the name, hotel or figure."));
			}
		};
		img.src = attempt ? `${url}&retry=${attempt}` : url;
	});
}

/**
 * Load all images for planned frames.
 * @param {PlannedFrame[]} frames
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<HTMLImageElement[]>}
 */
async function loadFrames(frames, onProgress) {
	const urls = [...new Set(frames.map((f) => f.url))];
	let done = 0;
	const imgs = new Map();
	await runLimited(urls, IMAGE_PARALLEL, async (u) => {
		imgs.set(u, await loadImage(u));
		onProgress?.(++done, urls.length);
	});
	return frames.map((f) => imgs.get(f.url));
}

/**
 * Offset that puts an image's bottom centre where a standing avatar's
 * bottom centre is. A standing image is 64 x 110 (offset 0). The Lay image
 * is turned on its side (110 x 64), so without this offset it floats.
 * @param {HTMLImageElement} img
 * @returns {[number, number]} [dx, dy] in image pixels.
 */
function imageOffset(img) {
	const s = Math.max(1, Math.round(Math.max(img.width, img.height) / 110));
	return [Math.round((64 * s - img.width) / 2), 110 * s - img.height];
}

/**
 * Compute the stage box that holds the avatar in every frame.
 * @param {PlannedFrame[]} frames
 * @param {HTMLImageElement[]} imgs
 * @param {number} pad Empty space around the avatar, in pixels.
 * @returns {{ width: number, height: number, ox: number, oy: number }} ox/oy shift frame positions into the box.
 */
function stageBox(frames, imgs, pad = 8) {
	let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
	frames.forEach((f, i) => {
		const [dx, dy] = imageOffset(imgs[i]);
		minX = Math.min(minX, f.x + dx);
		minY = Math.min(minY, f.y + dy);
		maxX = Math.max(maxX, f.x + dx + imgs[i].width);
		maxY = Math.max(maxY, f.y + dy + imgs[i].height);
	});
	return {
		width: Math.ceil(maxX - minX + pad * 2),
		height: Math.ceil(maxY - minY + pad * 2),
		ox: pad - minX,
		oy: pad - minY,
	};
}

/**
 * Pad a stage box to a square. The longer side stays the same and the shorter
 * side gets equal empty space on both ends, so nothing is cut off. A long walk
 * therefore gives a big square with much empty space.
 * @param {{ width: number, height: number, ox: number, oy: number }} box From stageBox.
 * @returns {{ width: number, height: number, ox: number, oy: number }}
 */
function squareBox(box) {
	const side = Math.max(box.width, box.height);
	return {
		width: side,
		height: side,
		ox: box.ox + Math.floor((side - box.width) / 2),
		oy: box.oy + Math.floor((side - box.height) / 2),
	};
}

/**
 * Draw one frame on a canvas.
 * @param {CanvasRenderingContext2D} ctx
 * @param {PlannedFrame} frame
 * @param {HTMLImageElement} img
 * @param {{ ox: number, oy: number }} box
 * @param {string|null} background Colour or texture key (lib/backgrounds.js), or null for transparent.
 * @param {number} zoom Whole-number pixel zoom.
 */
function drawFrame(ctx, frame, img, box, background, zoom = 1) {
	const c = ctx.canvas;
	ctx.imageSmoothingEnabled = false;
	ctx.clearRect(0, 0, c.width, c.height);
	paintBackground(ctx, background, zoom);
	ctx.drawImage(
		img,
		Math.round(frame.x + imageOffset(img)[0] + box.ox) * zoom,
		Math.round(frame.y + imageOffset(img)[1] + box.oy) * zoom,
		img.width * zoom,
		img.height * zoom
	);
}

/**
 * Render all frames to a GIF.
 * @param {PlannedFrame[]} frames
 * @param {HTMLImageElement[]} imgs
 * @param {object} opts
 * @param {number} opts.fps Frames per second.
 * @param {string|null} opts.background Colour or texture key (lib/backgrounds.js), or null for transparent.
 * @param {number} opts.zoom Whole-number pixel zoom (1-4).
 * @param {boolean} [opts.square] Pad the GIF to a square (see squareBox).
 * @returns {Blob}
 */
function renderGif(frames, imgs, { fps, background, zoom, square = false }) {
	const fit = stageBox(frames, imgs);
	const box = square ? squareBox(fit) : fit;
	const canvas = document.createElement("canvas");
	canvas.width = box.width * zoom;
	canvas.height = box.height * zoom;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	const data = frames.map((f, i) => {
		drawFrame(ctx, f, imgs[i], box, background, zoom);
		return ctx.getImageData(0, 0, canvas.width, canvas.height);
	});
	return encodeGif(data, { delayMs: 1000 / fps });
}
