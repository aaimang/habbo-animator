/**
 * Preset files: save a timeline or a group scene as JSON, and open it again.
 *
 * One file format for both pages. A file holds the GIF settings and a list of
 * avatars. Each avatar has its look (Habbo name or figure code), its start
 * tile, and its clips in order (pose, move, direction, face, wave, hand item,
 * sign and length). "seconds", "does" and "handItemName" are only there for
 * people who read the file; opening a file ignores them.
 *
 * Needs lib/clip-renderer.js, lib/hand-items.js, lib/clip-helpers.js and
 * lib/clip-editor.js first (newClip, cleanClip, clipSummary, handItemName).
 *
 * Limits: a file from a newer version of this format is refused. Unknown or
 * wrong values go back to their defaults, the same as saved browser data.
 */

const PRESET_FORMAT = "habbo-animator-preset";
const PRESET_VERSION = 1;
/** Larger files are refused before they are read: a real preset is a few kB. */
const PRESET_MAX_BYTES = 512 * 1024;
/** More avatars or clips than this in one file is not a real preset. */
const PRESET_MAX_ACTORS = 10;
const PRESET_MAX_CLIPS = 600;
/** Same rule as the wardrobe: a figure code has only letters, digits, dots and hyphens. */
const PRESET_FIGURE_RE = /^[A-Za-z0-9.-]+$/;

/**
 * One clip as it is written to the file.
 * @param {PageClip} c
 * @param {number} fps Frames per second, for the "seconds" note.
 */
function presetClip(c, fps) {
	const out = {
		does: clipSummary(c),
		frames: c.frames,
		seconds: +(c.frames / fps).toFixed(2),
		pose: c.pose,
		move: c.move,
		tileFrames: c.tileFrames,
		body: c.body,
		headTurn: c.headTurn,
		face: c.gesture,
		wave: c.wave,
		hand: c.hand,
		handItem: c.handItem,
		sign: c.sign,
	};
	if (c.hand !== "none") out.handItemName = handItemName(c.handItem);
	return out;
}

/**
 * Build the object to save.
 * @param {{ kind: "avatar" | "scene", name: string, settings: object,
 *   actors: { name: string, mode: string, value: string, tile?: number[], clips: PageClip[] }[] }} p
 */
function buildPreset(p) {
	const fps = p.settings.fps || 8;
	return {
		format: PRESET_FORMAT,
		version: PRESET_VERSION,
		kind: p.kind,
		name: p.name,
		savedAt: new Date().toISOString(),
		settings: p.settings,
		actors: p.actors.map((a) => {
			const out = { name: a.name, look: { by: a.mode === "user" ? "name" : "figure", value: a.value } };
			if (a.tile) out.tile = a.tile;
			out.totalFrames = a.clips.reduce((n, c) => n + c.frames, 0);
			out.clips = a.clips.map((c) => presetClip(c, fps));
			return out;
		}),
	};
}

/** A safe file name from a preset name, for example "wedding-2026-12-03.json". */
function presetFileName(name) {
	const slug = String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "preset";
	return `habbo-animator-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
}

/** Save a preset object as a .json file on the user's device. */
function downloadPreset(preset) {
	const blob = new Blob([JSON.stringify(preset, null, 2) + "\n"], { type: "application/json" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = presetFileName(preset.name);
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Check a parsed file and turn it back into page data.
 * @param {any} data Parsed JSON.
 * @returns {{ kind: "avatar" | "scene", name: string, settings: Record<string, any>,
 *   actors: { name: string, mode: "user" | "figure", value: string, tile: number[] | null, clips: PageClip[] }[] }}
 * @throws {Error} With a message for the user when the file is not a preset.
 */
function parsePreset(data) {
	if (!data || typeof data !== "object" || data.format !== PRESET_FORMAT) {
		throw new Error("This file is not a Habbo Animator preset.");
	}
	if (!Number.isInteger(data.version) || data.version > PRESET_VERSION) {
		throw new Error("This preset is from a newer version of Habbo Animator. Reload the page to get the newest version.");
	}
	if (!Array.isArray(data.actors) || !data.actors.length) throw new Error("The preset has no avatars.");
	if (data.actors.length > PRESET_MAX_ACTORS) throw new Error(`The preset has ${data.actors.length} avatars. Use ${PRESET_MAX_ACTORS} or fewer.`);
	const num = (v) => (Number.isFinite(v) ? Math.max(-20, Math.min(20, Math.round(v))) : 0);
	let clipCount = 0;
	const actors = data.actors.map((a, i) => {
		if (!a || !Array.isArray(a.clips) || !a.clips.length) throw new Error(`Avatar ${i + 1} in the preset has no clips.`);
		clipCount += a.clips.length;
		if (clipCount > PRESET_MAX_CLIPS) throw new Error(`The preset has more than ${PRESET_MAX_CLIPS} clips.`);
		const look = a.look && typeof a.look === "object" ? a.look : {};
		const value = String(look.value ?? "").trim().slice(0, 400);
		if (look.by !== "name" && value && !PRESET_FIGURE_RE.test(value)) {
			throw new Error(`The figure code of avatar ${i + 1} has characters that are not allowed. Use only letters, digits, dots and hyphens.`);
		}
		return {
			name: String(a.name ?? `Avatar ${i + 1}`).slice(0, 40),
			mode: look.by === "name" ? "user" : "figure",
			value,
			tile: Array.isArray(a.tile) ? [num(a.tile[0]), num(a.tile[1])] : null,
			clips: a.clips.map((c) => {
				const src = c && typeof c === "object" ? c : {};
				return cleanClip(newClip({
					frames: src.frames, pose: src.pose, move: src.move, tileFrames: src.tileFrames,
					body: src.body, headTurn: src.headTurn, gesture: src.face ?? src.gesture,
					wave: src.wave, hand: src.hand, handItem: src.handItem, sign: src.sign,
				}));
			}),
		};
	});
	return {
		kind: data.kind === "scene" ? "scene" : "avatar",
		name: String(data.name ?? "").slice(0, 60),
		settings: data.settings && typeof data.settings === "object" ? data.settings : {},
		actors,
	};
}

/**
 * Read a File from an <input type="file"> and parse it.
 * @param {File} file
 * @returns {Promise<ReturnType<typeof parsePreset>>}
 */
async function readPresetFile(file) {
	// The page reads the file only as JSON text, so this is for a clear message, not for safety.
	if (!/\.json$/i.test(file.name) && file.type !== "application/json") {
		throw new Error("Only .json preset files can be opened.");
	}
	if (file.size > PRESET_MAX_BYTES) throw new Error("The file is too large to be a preset.");
	let data;
	try {
		data = JSON.parse(await file.text());
	} catch {
		throw new Error("The file is not valid JSON.");
	}
	return parsePreset(data);
}

/**
 * Use a value only if the <select> has it as an option.
 * @param {HTMLSelectElement} select
 * @param {unknown} value
 * @param {string | number} fallback
 */
function presetOption(select, value, fallback) {
	return [...select.options].some((o) => o.value === String(value)) ? value : fallback;
}

/**
 * Connect the "Save to file" and "Open file" buttons of a page.
 * @param {{ save: HTMLButtonElement, open: HTMLButtonElement, input: HTMLInputElement, msg: HTMLElement,
 *   build: () => object, apply: (p: ReturnType<typeof parsePreset>, fileName: string) => string }} o
 *   apply() loads the preset into the page and returns the message to show; it throws to refuse.
 */
function bindPresetButtons(o) {
	const say = (text, isError = false) => {
		o.msg.textContent = text;
		o.msg.classList.toggle("error", isError);
	};
	o.save.addEventListener("click", () => {
		const p = /** @type {any} */ (o.build());
		downloadPreset(p);
		say(`Saved "${presetFileName(p.name)}" to your downloads.`);
	});
	/** Open one file, from the button or from a drop. */
	const openFile = async (file, fromDrop = false) => {
		try {
			say(o.apply(await readPresetFile(file), file.name));
		} catch (err) {
			say(`Could not open "${file.name}". ${err.message}`, true);
		}
		// A drop can happen far from the message: show it.
		if (fromDrop) o.msg.scrollIntoView({ block: "nearest", behavior: "smooth" });
	};
	o.open.addEventListener("click", () => o.input.click());
	o.input.addEventListener("change", () => {
		const file = o.input.files?.[0];
		o.input.value = ""; // the same file can be opened again
		if (file) openFile(file);
	});
	bindPresetDrop((file) => openFile(file, true));
}

/**
 * Open a preset file that is dropped anywhere on the page.
 *
 * Only drags that carry files start it, so drags of clips, avatar cards,
 * text or images inside the page work as before. Without this, the browser
 * leaves the page and shows the dropped file.
 * Limits: phone browsers almost never drag files in from other apps. Only the
 * first dropped file is used.
 * @param {(file: File) => void} onFile
 */
function bindPresetDrop(onFile) {
	const frame = document.createElement("div");
	frame.className = "preset-drop";
	frame.hidden = true;
	frame.innerHTML = '<p class="preset-drop-box">Drop a preset file to open it</p>';
	document.body.append(frame);

	const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes("Files");
	// dragenter and dragleave fire for each child element: count them.
	let depth = 0;
	const hide = () => {
		depth = 0;
		frame.hidden = true;
	};
	window.addEventListener("dragenter", (e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		depth++;
		frame.hidden = false;
	});
	window.addEventListener("dragover", (e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		e.dataTransfer.dropEffect = "copy";
	});
	window.addEventListener("dragleave", (e) => {
		if (!hasFiles(e)) return;
		depth = Math.max(0, depth - 1);
		if (depth === 0) frame.hidden = true;
	});
	window.addEventListener("drop", (e) => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		hide();
		const file = e.dataTransfer.files[0];
		if (file) onFile(file);
	});
	// Escape or a drag that ends outside the window.
	window.addEventListener("dragend", hide);
	window.addEventListener("blur", hide);
}
