/**
 * Group scene renderer: many avatars on one isometric floor.
 *
 * Each actor has its own avatar, start tile and clip list. The planner reuses
 * planFrames() from clip-renderer.js for each actor, then puts all actors on
 * one stage. Every frame, actors are drawn back to front (by tile depth), so
 * an avatar in front covers an avatar behind it.
 *
 * Needs lib/clip-renderer.js and lib/gif-encoder.js first.
 */

/**
 * Feet point inside a normal-size (64 x 110) imager image, in pixels.
 * Measured: the lowest opaque row of a standing avatar is y = 106,
 * and the body is centred near x = 31.
 */
const SCENE_FOOT = { x: 32, y: 104 };

/**
 * Extra drop in pixels for the sit pose (normal size). The sit image ends
 * about 8 px higher than the stand image. Value set by eye so a floor-sitting
 * avatar touches its tile.
 */
const SCENE_SIT_DROP = 6;

/**
 * Extra drop in pixels for the Lay pose (normal size), after imageOffset()
 * lines the image bottom up with a standing avatar. It moves the lying body
 * from above the tile onto the tile. Value set by eye.
 */
const SCENE_LAY_DROP = 18;

/**
 * @typedef SceneActor
 * @property {string} name Short label shown in the page.
 * @property {"user"|"figure"} mode Look up a Habbo name or use a figure code.
 * @property {string} value Habbo name or figure code.
 * @property {string} [hotel] Hotel for a Habbo name. The scene hotel is used when missing.
 * @property {[number, number]} tile Start tile [x, y]. x grows down-right, y grows down-left.
 * @property {PageClip[]} clips The actor's timeline.
 */

/**
 * Screen position of a tile centre.
 * @param {number} tx Tile x (can be a fraction while walking).
 * @param {number} ty Tile y.
 * @param {number} scale 1 for normal size, 2 for large.
 * @returns {[number, number]}
 */
function tileToScreen(tx, ty, scale = 1) {
	return [(tx - ty) * 32 * scale, (tx + ty) * 16 * scale];
}

/**
 * @typedef SceneTrack
 * @property {PlannedFrame[]} frames
 * @property {{ tx: number, ty: number, sit: boolean, lay: boolean }[]} spots Tile position and pose per frame.
 */

/**
 * Plan all actors of a scene.
 * @param {SceneActor[]} actors
 * @param {{ hotel: string, size: "n"|"l" }} opts
 * @returns {{ length: number, scale: number, tracks: SceneTrack[], floor: { x0: number, x1: number, y0: number, y1: number } }}
 */
function planScene(actors, { hotel, size }) {
	const scale = size === "l" ? 2 : 1;
	let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
	const tracks = actors.map((a) => {
		const src = { hotel: a.hotel || hotel, mode: a.mode, value: a.value.trim(), size };
		const clips = a.clips.map((c) => ({
			...c,
			head: (c.body + (c.pose === "lay" ? 0 : c.headTurn || 0) + 8) % 8,
		}));
		const frames = planFrames(src, clips);
		const spots = frames.map((f) => {
			// Turn the walk offset (screen px) back into tiles.
			const ox = f.x / (32 * scale), oy = f.y / (16 * scale);
			const tx = a.tile[0] + (ox + oy) / 2;
			const ty = a.tile[1] + (oy - ox) / 2;
			x0 = Math.min(x0, tx); x1 = Math.max(x1, tx);
			y0 = Math.min(y0, ty); y1 = Math.max(y1, ty);
			const pose = clips[f.clipIndex].pose;
			return { tx, ty, sit: pose === "sit", lay: pose === "lay" };
		});
		return { frames, spots };
	});
	return {
		length: Math.max(1, ...tracks.map((t) => t.frames.length)),
		scale,
		tracks,
		floor: {
			x0: Math.floor(x0) - 1, x1: Math.ceil(x1) + 1,
			y0: Math.floor(y0) - 1, y1: Math.ceil(y1) + 1,
		},
	};
}

/**
 * Load all images of a planned scene.
 * @param {ReturnType<typeof planScene>} plan
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<HTMLImageElement[][]>} One image list per track.
 */
async function loadScene(plan, onProgress) {
	const all = plan.tracks.flatMap((t) => t.frames);
	const urls = [...new Set(all.map((f) => f.url))];
	let done = 0;
	const map = new Map();
	await runLimited(urls, IMAGE_PARALLEL, async (u) => {
		map.set(u, await loadImage(u));
		onProgress?.(++done, urls.length);
	});
	return plan.tracks.map((t) => t.frames.map((f) => map.get(f.url)));
}

/**
 * Draw items for one scene frame, back to front.
 * A track shorter than the scene holds its last frame.
 * @returns {{ img: HTMLImageElement, x: number, y: number }[]}
 */
function sceneItems(plan, imgs, i) {
	const s = plan.scale;
	const items = plan.tracks.map((t, k) => {
		const j = Math.min(i, t.frames.length - 1);
		const spot = t.spots[j];
		const [sx, sy] = tileToScreen(spot.tx, spot.ty, s);
		const img = imgs[k][j];
		const [dx, dy] = imageOffset(img);
		const drop = spot.sit ? SCENE_SIT_DROP : spot.lay ? SCENE_LAY_DROP : 0;
		return {
			img,
			x: sx - SCENE_FOOT.x * s + dx,
			y: sy - SCENE_FOOT.y * s + dy + drop * s,
			depth: spot.tx + spot.ty,
			order: k,
		};
	});
	return items.sort((a, b) => a.depth - b.depth || a.order - b.order);
}

/**
 * Stage box that holds the floor and every avatar in every frame.
 * @returns {{ width: number, height: number, ox: number, oy: number }}
 */
function sceneBox(plan, imgs, withFloor, pad = 12) {
	let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
	const s = plan.scale;
	for (let i = 0; i < plan.length; i++) {
		for (const it of sceneItems(plan, imgs, i)) {
			minX = Math.min(minX, it.x); minY = Math.min(minY, it.y);
			maxX = Math.max(maxX, it.x + it.img.width); maxY = Math.max(maxY, it.y + it.img.height);
		}
	}
	if (withFloor) {
		const f = plan.floor;
		for (const [tx, ty] of [[f.x0, f.y0], [f.x1, f.y0], [f.x0, f.y1], [f.x1, f.y1]]) {
			const [cx, cy] = tileToScreen(tx, ty, s);
			minX = Math.min(minX, cx - 32 * s); maxX = Math.max(maxX, cx + 32 * s);
			minY = Math.min(minY, cy - 16 * s); maxY = Math.max(maxY, cy + 16 * s);
		}
	}
	return {
		width: Math.ceil(maxX - minX + pad * 2),
		height: Math.ceil(maxY - minY + pad * 2),
		ox: pad - minX,
		oy: pad - minY,
	};
}

/**
 * @typedef SceneLook
 * @property {string|null} background Colour or texture key (lib/backgrounds.js), or null for transparent.
 * @property {{ a: string, b: string, line: string } | null} floor Tile colours, or null for no floor.
 * @property {number} zoom Whole-number pixel zoom.
 */

/**
 * Draw one scene frame.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<typeof planScene>} plan
 * @param {HTMLImageElement[][]} imgs
 * @param {number} i Frame number.
 * @param {ReturnType<typeof sceneBox>} box
 * @param {SceneLook} look
 */
function drawScene(ctx, plan, imgs, i, box, look) {
	const z = look.zoom, s = plan.scale;
	const c = ctx.canvas;
	ctx.imageSmoothingEnabled = false;
	ctx.clearRect(0, 0, c.width, c.height);
	paintBackground(ctx, look.background, z, { x: box.ox * z, y: box.oy * z, scale: s });
	if (look.floor) {
		const f = plan.floor;
		ctx.lineWidth = z;
		for (let tx = f.x0; tx <= f.x1; tx++) {
			for (let ty = f.y0; ty <= f.y1; ty++) {
				const [cx, cy] = tileToScreen(tx, ty, s);
				const X = (cx + box.ox) * z, Y = (cy + box.oy) * z;
				ctx.beginPath();
				ctx.moveTo(X, Y - 16 * s * z);
				ctx.lineTo(X + 32 * s * z, Y);
				ctx.lineTo(X, Y + 16 * s * z);
				ctx.lineTo(X - 32 * s * z, Y);
				ctx.closePath();
				ctx.fillStyle = (tx + ty) % 2 ? look.floor.a : look.floor.b;
				ctx.fill();
				ctx.strokeStyle = look.floor.line;
				ctx.stroke();
			}
		}
	}
	for (const it of sceneItems(plan, imgs, i)) {
		ctx.drawImage(
			it.img,
			Math.round(it.x + box.ox) * z,
			Math.round(it.y + box.oy) * z,
			it.img.width * z,
			it.img.height * z
		);
	}
}

/**
 * Render the whole scene to a GIF.
 * @param {ReturnType<typeof planScene>} plan
 * @param {HTMLImageElement[][]} imgs
 * @param {SceneLook & { fps: number }} look
 * @returns {Blob}
 */
function renderSceneGif(plan, imgs, look) {
	const box = sceneBox(plan, imgs, !!look.floor);
	const canvas = document.createElement("canvas");
	canvas.width = box.width * look.zoom;
	canvas.height = box.height * look.zoom;
	const ctx = canvas.getContext("2d", { willReadFrequently: true });
	const data = [];
	for (let i = 0; i < plan.length; i++) {
		drawScene(ctx, plan, imgs, i, box, look);
		data.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
	}
	return encodeGif(data, { delayMs: 1000 / look.fps });
}
