/**
 * Habbo Animator – Studio page.
 *
 * Holds the page state (avatar, clips, player options), binds the avatar and
 * player controls, plays the preview and exports the GIF. The clip form and
 * the timeline are the shared ClipEditor (lib/clip-editor.js). Frame planning
 * and GIF encoding live in lib/clip-renderer.js and lib/gif-encoder.js.
 */

const STORE_KEY = "habbo-animator:v1";
/** GIF canvas shapes: "fit" follows the animation, "square" pads it to a square. */
const SHAPES = ["fit", "square"];
/** Show the square hint when the animation is this many times wider than it is tall. */
const WIDE_RATIO = 1.5;
const MAX_TOTAL_FRAMES = 600;
const DEFAULT_FIGURE = "hr-893-61.hd-180-1.ch-215-96.lg-280-93.sh-290-101.ha-1013-1423";

/**
 * Example timelines for the "Example" menu.
 * Most examples walk back to where they started, so the GIF loops with no jump.
 * Farewell is the exception: it ends far away, and the GIF starts again.
 */
const PRESETS = {
	"hello": {
		label: "Walk in and wave hello",
		note: "Walks in, stops, turns to you, smiles and waves, blinks, then walks back.",
		clips: [
			walk(2, 12),
			stand(2, 2),
			stand(3, 2, { gesture: "sml" }),
			stand(3, 10, { wave: true, gesture: "sml" }),
			blink("stand", 3),
			stand(3, 3, { gesture: "sml" }),
			stand(6, 1),
			walk(6, 12),
		],
	},
	"welcome": {
		label: "Welcome",
		note: "Stands at the door, says welcome and waves, shows a heart sign, then offers you a present.",
		clips: [
			stand(3, 4, { gesture: "sml" }),
			stand(3, 10, { wave: true, gesture: "spk" }),
			blink("stand", 3),
			stand(3, 10, { sign: 11, gesture: "sml" }),
			stand(3, 8, { hand: "carry", handItem: PRESENT, gesture: "sml" }),
			blink("stand", 3, { hand: "carry", handItem: PRESENT }),
			stand(3, 7, { wave: true, gesture: "sml" }),
		],
	},
	"farewell": {
		label: "Farewell",
		note: "Says goodbye with a sad face and a wave, then walks away and waves to you one last time. The GIF starts again from the goodbye.",
		clips: [
			stand(3, 4, { gesture: "sad" }),
			stand(3, 10, { wave: true, gesture: "spk" }),
			blink("stand", 3),
			stand(3, 6, { wave: true, gesture: "sad" }),
			stand(2, 2, { gesture: "sad" }),
			walk(2, 12, { wave: true, headTurn: 1, gesture: "sad" }),
			stand(3, 8, { wave: true, gesture: "sml" }),
			blink("stand", 3),
			stand(3, 5, { gesture: "sml" }),
		],
	},
	"coffee": {
		label: "Coffee walk",
		note: "Walks a square with a cup. Stops at one corner for a sip and looks at you.",
		clips: [
			walk(2, 8, { hand: "carry", handItem: CUP }),
			stand(2, 2, { hand: "carry", handItem: CUP }),
			stand(2, 6, { hand: "drink", handItem: CUP }),
			stand(2, 3, { hand: "carry", handItem: CUP, headTurn: 1, gesture: "sml" }),
			blink("stand", 2, { hand: "carry", handItem: CUP, headTurn: 1 }),
			walk(4, 8, { hand: "carry", handItem: CUP }),
			walk(6, 8, { hand: "carry", handItem: CUP }),
			walk(0, 8, { hand: "carry", handItem: CUP }),
		],
	},
	"heart": {
		label: "Heart sign parade",
		note: "Walks with a heart sign up, stops to show it to you, then walks back.",
		clips: [
			walk(2, 12, { sign: 11, gesture: "sml" }),
			stand(3, 6, { sign: 11, gesture: "sml" }),
			blink("stand", 3, { sign: 11 }),
			stand(3, 4, { sign: 11, gesture: "sml" }),
			walk(6, 12, { sign: 11, gesture: "sml" }),
		],
	},
	"countdown": {
		label: "Countdown 3, 2, 1",
		note: "Walks in, counts down with number signs, cheers with a wave, then walks away.",
		clips: [
			walk(2, 8),
			stand(3, 2),
			stand(3, 6, { sign: 3 }),
			stand(3, 6, { sign: 2 }),
			stand(3, 6, { sign: 1, gesture: "srp" }),
			stand(3, 8, { wave: true, gesture: "sml" }),
			stand(3, 4, { sign: 15, gesture: "sml" }),
			walk(6, 8),
		],
	},
	"countdown-10": {
		label: "Countdown from 10",
		note: "Walks from left to right, turns to face you, then counts down from 10 to 0 with one sign per second and cheers.",
		clips: [
			// Direction 1 moves straight to the right on the screen.
			walk(1, 12, { gesture: "sml" }),
			stand(3, 2),
			// 8 frames = 1 second at 8 fps.
			...[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => stand(3, 8, { sign: n, gesture: n <= 3 ? "srp" : "spk" })),
			stand(3, 8, { sign: 0, gesture: "sml" }),
			stand(3, 8, { wave: true, gesture: "sml" }),
			stand(3, 6, { sign: 15, gesture: "sml" }),
		],
	},
	"referee": {
		label: "Referee",
		note: "Runs in, gives a yellow card, then a red card with an angry face, and runs back.",
		clips: [
			walk(2, 8, { tileFrames: 2 }),
			stand(3, 2),
			stand(3, 6, { sign: 17, gesture: "agr" }),
			stand(3, 2, { gesture: "agr" }),
			stand(3, 8, { sign: 16, gesture: "agr" }),
			blink("stand", 3),
			walk(6, 8, { tileFrames: 2 }),
		],
	},
	"chat-stroll": {
		label: "Talk while walking",
		note: "Walks and talks with the head turned to you, waves, then walks back still talking.",
		clips: [
			walk(2, 12, { gesture: "spk", headTurn: 1 }),
			stand(3, 8, { gesture: "spk", wave: true }),
			blink("stand", 3),
			walk(6, 12, { gesture: "spk", headTurn: -1 }),
		],
	},
	"sit-drink": {
		label: "Sit down with a drink",
		note: "Walks in with a drink, sits, sips, talks and waves, then stands up and walks back.",
		clips: [
			walk(2, 8, { hand: "carry", handItem: PINK_DRINK }),
			sit(2, 4, { hand: "carry", handItem: PINK_DRINK }),
			sit(2, 6, { hand: "drink", handItem: PINK_DRINK }),
			sit(2, 6, { hand: "carry", handItem: PINK_DRINK, gesture: "spk", headTurn: 1 }),
			blink("sit", 2, { hand: "carry", handItem: PINK_DRINK, headTurn: 1 }),
			sit(2, 6, { wave: true, gesture: "sml", headTurn: 1 }),
			stand(6, 2, { hand: "carry", handItem: PINK_DRINK }),
			walk(6, 8, { hand: "carry", handItem: PINK_DRINK }),
		],
	},
	"walk-square": {
		label: "Walk a square and wave",
		note: "Walks around a square and waves all the time.",
		clips: [2, 4, 6, 0].map((body) => walk(body, 8, { wave: true, gesture: "sml" })),
	},
	"turn-around": {
		label: "Turn around",
		note: "Turns in place, one direction every 2 frames.",
		clips: [2, 3, 4, 5, 6, 7, 0, 1].map((body) => stand(body, 2, { gesture: "srp" })),
	},
	"ice-cream": {
		label: "Ice cream on a hot day",
		note: "Walks in with an ice cream, licks it twice, drops it, then walks away sad.",
		clips: [
			walk(2, 8, { hand: "carry", handItem: ICE_CREAM, gesture: "sml" }),
			stand(3, 2, { hand: "carry", handItem: ICE_CREAM }),
			stand(3, 6, { hand: "drink", handItem: ICE_CREAM, gesture: "sml" }),
			stand(3, 4, { hand: "carry", handItem: ICE_CREAM, gesture: "sml" }),
			stand(3, 6, { hand: "drink", handItem: ICE_CREAM, gesture: "sml" }),
			stand(3, 2, { hand: "carry", handItem: ICE_CREAM, gesture: "srp" }),
			stand(3, 8, { gesture: "srp" }),
			stand(3, 6, { gesture: "sad" }),
			walk(6, 8, { gesture: "sad" }),
		],
	},
	"bookworm": {
		label: "Bookworm",
		note: "Sits down to read, falls asleep, wakes up with a ! sign, then walks away.",
		clips: [
			walk(2, 8),
			sit(2, 8, { hand: "carry", handItem: RED_BOOK }),
			blink("sit", 2, { hand: "carry", handItem: RED_BOOK }),
			sit(2, 7, { hand: "carry", handItem: RED_BOOK, gesture: "sml" }),
			sit(2, 6, { hand: "carry", handItem: RED_BOOK, gesture: "eyb" }),
			lie(2, 12, { gesture: "eyb" }),
			lie(2, 2, { gesture: "srp" }),
			sit(2, 4, { gesture: "srp" }),
			stand(2, 6, { sign: 13, gesture: "srp" }),
			walk(6, 8),
		],
	},
	"rate-my-outfit": {
		label: "Rate my outfit",
		note: "Turns slowly to show the outfit from all sides, scores it 7, 8, 9, 10, then smiles.",
		clips: [
			...[3, 4, 5, 6, 7, 0, 1, 2].map((body) => stand(body, 3, { gesture: "sml" })),
			...[7, 8, 9, 10].map((n) => stand(3, 6, { sign: n, gesture: n === 10 ? "srp" : "sml" })),
			stand(3, 8, { sign: 15, gesture: "sml" }),
		],
	},
	"love-letter": {
		label: "Love letter",
		note: "Walks in with a rose, looks left and right, shows a heart, then walks away shy.",
		clips: [
			walk(2, 8, { hand: "carry", handItem: ROSE, gesture: "sml" }),
			stand(2, 4, { hand: "carry", handItem: ROSE, headTurn: -1 }),
			stand(2, 4, { hand: "carry", handItem: ROSE, headTurn: 1 }),
			stand(3, 10, { sign: 11, gesture: "sml" }),
			blink("stand", 3, { hand: "carry", handItem: ROSE }),
			stand(3, 5, { hand: "carry", handItem: ROSE, gesture: "sml" }),
			walk(6, 8, { hand: "carry", handItem: ROSE, gesture: "sml" }),
		],
	},
	"bad-news": {
		label: "Bad news call",
		note: "Walks and talks on the phone, gets a shock, shows the skull sign, sits down sad and walks away.",
		clips: [
			walk(2, 8, { hand: "carry", handItem: PHONE, gesture: "spk" }),
			stand(3, 6, { hand: "carry", handItem: PHONE, gesture: "spk" }),
			stand(3, 4, { hand: "carry", handItem: PHONE, gesture: "srp" }),
			stand(3, 8, { sign: 12, gesture: "srp" }),
			sit(2, 10, { gesture: "sad" }),
			stand(6, 2, { gesture: "sad" }),
			walk(6, 8, { gesture: "sad" }),
		],
	},
	"warm-up": {
		label: "Workout warm-up",
		note: "Runs a small square, drinks an energy drink, does two dumbbell curls, then waves.",
		clips: [
			...[2, 4, 6, 0].map((body) => run(body, 4, { gesture: "agr" })),
			stand(3, 8, { hand: "drink", handItem: ENERGY_DRINK, gesture: "sml" }),
			stand(3, 4, { hand: "carry", handItem: DUMBBELL, gesture: "agr" }),
			stand(3, 4, { hand: "drink", handItem: DUMBBELL, gesture: "agr" }),
			stand(3, 4, { hand: "carry", handItem: DUMBBELL, gesture: "agr" }),
			stand(3, 4, { hand: "drink", handItem: DUMBBELL, gesture: "agr" }),
			stand(3, 8, { wave: true, gesture: "sml" }),
		],
	},
	/* The next examples step one tile to the side (direction 1 or 5) and back.
	   The GIF frame gets wider than a still avatar, so it is close to a square. */
	"yes-no": {
		label: "Yes / No",
		note: "Steps right and shows a smile sign (yes), steps back and shows a skull sign (no). Good as a chat reaction.",
		clips: [
			walk(1, 4, { gesture: "sml" }),
			stand(3, 10, { sign: 15, gesture: "sml" }),
			blink("stand", 3),
			walk(5, 4),
			stand(3, 10, { sign: 12, gesture: "agr" }),
			blink("stand", 3),
		],
	},
	"thinking": {
		label: "Thinking…",
		note: "Looks left and right, steps to the side and back, then gets an idea with a ! sign.",
		clips: [
			stand(3, 6, { headTurn: -1 }),
			stand(3, 6, { headTurn: 1 }),
			blink("stand", 3),
			walk(1, 4),
			stand(3, 6, { headTurn: -1 }),
			walk(5, 4),
			stand(3, 8, { sign: 13, gesture: "srp" }),
			stand(3, 5, { gesture: "sml" }),
		],
	},
	"coffee-break": {
		label: "Coffee break",
		note: "Steps right with a cup, sips, shows a smile sign, then steps back.",
		clips: [
			walk(1, 4, { hand: "carry", handItem: CUP }),
			stand(3, 6, { hand: "drink", handItem: CUP }),
			stand(3, 6, { sign: 15, gesture: "sml" }),
			stand(3, 4, { hand: "carry", handItem: CUP, gesture: "sml" }),
			walk(5, 4, { hand: "carry", handItem: CUP }),
			blink("stand", 3, { hand: "carry", handItem: CUP }),
			stand(3, 5, { hand: "carry", handItem: CUP }),
		],
	},
	"victory-dance": {
		label: "Victory dance",
		note: "Spins with a wave, steps right, holds up the trophy, then steps back.",
		clips: [
			...[3, 4, 5, 4, 3, 2, 1, 2].map((body) => stand(body, 2, { wave: true, gesture: "sml" })),
			walk(1, 4, { gesture: "sml" }),
			stand(3, 10, { hand: "carry", handItem: TROPHY, wave: true, gesture: "sml" }),
			stand(3, 6, { hand: "carry", handItem: TROPHY, gesture: "sml" }),
			walk(5, 4, { hand: "carry", handItem: TROPHY, gesture: "sml" }),
		],
	},
	"angry-stomp": {
		label: "Angry stomp",
		note: "Stomps one tile right and back with an angry face, then shows a red card.",
		clips: [
			walk(1, 4, { gesture: "agr" }),
			stand(3, 4, { gesture: "agr" }),
			walk(5, 4, { gesture: "agr" }),
			stand(3, 4, { gesture: "agr" }),
			stand(3, 8, { sign: 16, gesture: "agr" }),
			stand(3, 4, { gesture: "spk" }),
		],
	},
	"step-hello": {
		label: "Step in and say hello",
		note: "Steps in from the side, waves with a smile, then steps back. Pair it with Step out and say goodbye.",
		clips: [
			walk(1, 4, { gesture: "sml" }),
			stand(3, 10, { wave: true, gesture: "sml" }),
			blink("stand", 3),
			stand(3, 3, { gesture: "sml" }),
			walk(5, 4, { gesture: "sml" }),
		],
	},
	"step-goodbye": {
		label: "Step out and say goodbye",
		note: "Waves with a sad face, steps out to the side while it waves, then steps back. Pair it with Step in and say hello.",
		clips: [
			stand(3, 8, { wave: true, gesture: "sad" }),
			walk(5, 4, { wave: true, gesture: "sad" }),
			stand(3, 6, { wave: true, gesture: "sad" }),
			walk(1, 4, { gesture: "sad" }),
		],
	},
};

function defaultState() {
	return {
		avatar: { hotel: "com", mode: "figure", value: DEFAULT_FIGURE, size: "n" },
		fps: 8,
		zoom: 2,
		bg: "",
		shape: "fit",
		selected: 0,
		preset: "hello",
		clips: structuredClone(PRESETS.hello.clips),
	};
}

function loadState() {
	try {
		const raw = localStorage.getItem(STORE_KEY);
		if (!raw) return defaultState();
		const s = { ...defaultState(), ...JSON.parse(raw) };
		s.clips = (s.clips?.length ? s.clips : defaultState().clips).map((c) => cleanClip(newClip(c)));
		s.selected = Math.min(Math.max(0, s.selected | 0), s.clips.length - 1);
		if (!(s.preset in PRESETS)) s.preset = "";
		// Saved colours from an older palette are not in the menu any more.
		if (![...document.querySelectorAll("#bg option")].some((o) => o.value === s.bg)) s.bg = "";
		if (!SHAPES.includes(s.shape)) s.shape = "fit";
		return s;
	} catch {
		return defaultState();
	}
}

const state = loadState();
// A link like index.html?example=coffee opens that example (used by the guide page).
{
	const ex = new URLSearchParams(location.search).get("example");
	if (ex && PRESETS[ex]) {
		state.clips = structuredClone(PRESETS[ex].clips).map((c) => newClip(c));
		state.selected = 0;
		state.preset = ex;
	}
}
const saveState = () => localStorage.setItem(STORE_KEY, JSON.stringify(state));
// Save the example and drop ?example= from the address, so a reload keeps edits.
if (new URLSearchParams(location.search).has("example")) {
	saveState();
	history.replaceState(null, "", location.pathname + location.hash);
}

/* ---------- DOM ---------- */
const $ = (sel) => document.querySelector(sel);
const el = {
	hotel: $("#hotel"),
	size: $("#size"),
	value: $("#avatar-value"),
	valueLabel: $("#avatar-value-label"),
	canvas: $("#canvas"),
	stage: $("#stage"),
	status: $("#status"),
	play: $("#btn-play"),
	scrub: $("#scrub"),
	fps: $("#fps"),
	zoom: $("#zoom"),
	bg: $("#bg"),
	shape: $("#shape"),
	shapeHint: $("#shape-hint"),
	timeline: $("#timeline"),
	preset: $("#preset"),
	presetNote: $("#preset-note"),
	gif: $("#btn-gif"),
	result: $("#result"),
	resultImg: $("#result-img"),
	resultLink: $("#result-link"),
	resultInfo: $("#result-info"),
};
const ctx = el.canvas.getContext("2d");
/* Fit or 100% preview (lib/preview-size.js). The CSS height limit for Fit is min(50vh, 368px). */
bindPreviewSize({
	stage: el.stage,
	canvas: el.canvas,
	mount: $("#preview-size"),
	maxHeight: () => Math.min(innerHeight * 0.5, 368),
});

for (const [key, p] of Object.entries(PRESETS)) {
	el.preset.append(new Option(p.label, key));
}
const CUSTOM_NOTE = "Your own timeline. Clips play from left to right, and the GIF loops back to the first clip.";

/* The clip form and the timeline. The editor changes state.clips and state.selected. */
const editor = new ClipEditor({
	form: $("#clip-form"),
	timeline: el.timeline,
	prefix: "one",
	getFps: () => state.fps,
	onChange: (rebuild) => changed(rebuild),
	onSeek: (f) => {
		// Pause even while the frames rebuild, so the preview stays on this frame.
		setPlaying(false);
		cur = built ? Math.min(f, built.frames.length - 1) : f;
		draw();
	},
});

/* ---------- State <-> form ---------- */
function avatarSource() {
	return { ...state.avatar, value: state.avatar.value.trim() };
}

function writeForm() {
	const a = state.avatar;
	el.hotel.value = a.hotel;
	el.size.value = a.size;
	document.querySelector(`input[name=mode][value=${a.mode}]`).checked = true;
	el.value.value = a.value;
	el.valueLabel.textContent = a.mode === "user" ? "Habbo name" : "Figure code";
	el.value.placeholder = a.mode === "user" ? "for example: alynva" : "hr-893-61.hd-180-1.ch-215-96…";

	el.fps.value = state.fps;
	el.zoom.value = state.zoom;
	el.bg.value = state.bg;
	el.shape.value = state.shape;
	el.stage.style.background = backgroundBase(state.bg);
	el.preset.value = state.preset || "";
	el.presetNote.textContent = PRESETS[state.preset]?.note ?? CUSTOM_NOTE;
}

function readAvatar() {
	const a = state.avatar;
	a.hotel = el.hotel.value;
	a.size = el.size.value;
	const mode = document.querySelector("input[name=mode]:checked").value;
	if (mode !== a.mode) {
		a.mode = mode;
		a.value = mode === "figure" ? DEFAULT_FIGURE : "";
	} else {
		a.value = el.value.value;
	}
	state.fps = +el.fps.value;
	state.zoom = +el.zoom.value;
	state.bg = el.bg.value;
	state.shape = el.shape.value;
}

$(".side").addEventListener("input", (e) => {
	// The clip editor handles its own fields.
	if (e.target.closest("#clip-form")) return;
	readAvatar();
	// A new avatar keeps the example. Wait for the user to stop typing a name.
	changed(true, e.target === el.value ? 600 : 150, true);
});
el.value.addEventListener("change", () => changed(true, 0, true));
for (const s of [el.fps, el.zoom, el.bg, el.shape]) {
	s.addEventListener("change", () => {
		readAvatar();
		changed(false);
		editor.render();
		resizeCanvas();
	});
}

el.preset.addEventListener("change", () => {
	const p = PRESETS[el.preset.value];
	if (!p) return;
	state.clips = structuredClone(p.clips).map((c) => newClip(c));
	state.selected = 0;
	state.preset = el.preset.value;
	changed(true, 150, true);
	editor.render();
});
/* ---------- Preset file (lib/preset-file.js) ---------- */
bindPresetButtons({
	save: $("#preset-save"),
	open: $("#preset-open"),
	input: $("#preset-input"),
	msg: $("#preset-msg"),
	build: () => buildPreset({
		kind: "avatar",
		name: PRESETS[state.preset]?.label ?? "My timeline",
		settings: { hotel: state.avatar.hotel, size: state.avatar.size, fps: state.fps, zoom: state.zoom, bg: state.bg, shape: state.shape },
		actors: [{ name: "Your avatar", mode: state.avatar.mode, value: state.avatar.value.trim(), clips: state.clips }],
	}),
	apply(p, fileName) {
		if (p.actors.length > 1) {
			throw new Error(`It is a group scene with ${p.actors.length} avatars. Open it on the Group scene page.`);
		}
		const a = p.actors[0];
		const s = p.settings;
		state.avatar = {
			hotel: presetOption(el.hotel, s.hotel, state.avatar.hotel),
			size: presetOption(el.size, s.size, state.avatar.size),
			mode: a.mode,
			value: a.value || (a.mode === "figure" ? DEFAULT_FIGURE : ""),
		};
		state.fps = +presetOption(el.fps, s.fps, state.fps);
		state.zoom = +presetOption(el.zoom, s.zoom, state.zoom);
		state.bg = presetOption(el.bg, s.bg, state.bg);
		state.shape = presetOption(el.shape, s.shape, state.shape);
		state.clips = a.clips;
		state.selected = 0;
		state.preset = "";
		changed(true, 0, false);
		editor.render();
		resizeCanvas();
		return `Opened "${fileName}": ${a.clips.length} clips.`;
	},
});

/* ---------- Wardrobe (static/wardrobe.js) ---------- */
window.WARDROBE_HOST = {
	targets: () => ["Your avatar"],
	active: () => 0,
	source: () => avatarSource(),
	apply(_i, figure) {
		state.avatar.mode = "figure";
		state.avatar.value = figure;
		// A new look keeps the example, as typing a new figure code does.
		changed(true, 0, true);
	},
};

/* ---------- Preview ---------- */
/** @type {{ frames: PlannedFrame[], imgs: HTMLImageElement[], box: ReturnType<typeof stageBox> } | null} */
let built = null;
/** @type {Promise<void> | null} */
let building = null;
let buildToken = 0;
let rebuildTimer = 0;
let cur = 0;
let playing = true;

function setStatus(text, isError = false) {
	el.status.textContent = text;
	el.status.classList.toggle("error", isError);
}

/**
 * Call after any state change.
 * @param {boolean} rebuild True when the frames change and images must load.
 * @param {number} wait Debounce time in ms.
 * @param {boolean} keepPreset True when an example was loaded, so its note stays.
 */
function changed(rebuild, wait = 150, keepPreset = false) {
	// An edit to the clips makes the timeline your own, no longer the example.
	if (rebuild && !keepPreset) state.preset = "";
	saveState();
	writeForm();
	if (!rebuild) return;
	clearTimeout(rebuildTimer);
	rebuildTimer = setTimeout(() => { building = rebuildFrames(); }, wait);
}

async function rebuildFrames() {
	const token = ++buildToken;
	const src = avatarSource();
	if (!src.value) {
		setStatus(src.mode === "user" ? "Type a Habbo name." : "Paste a figure code.", true);
		return;
	}
	const total = state.clips.reduce((n, c) => n + c.frames, 0);
	if (total > MAX_TOTAL_FRAMES) {
		setStatus(`The timeline has ${total} frames. Use ${MAX_TOTAL_FRAMES} or fewer.`, true);
		return;
	}
	const frames = planFrames(src, state.clips.map(toEngineClip));
	setStatus("Loading avatar images…");
	try {
		const imgs = await loadFrames(frames, (done, all) => {
			if (token === buildToken) setStatus(`Loading avatar images ${done} of ${all}…`);
		});
		if (token !== buildToken) return;
		built = { frames, imgs, box: stageBox(frames, imgs) };
		// The images loaded, so a Habbo name exists: the wardrobe may save its look.
		document.dispatchEvent(new Event("wardrobe:loaded"));
		cur = Math.min(cur, frames.length - 1);
		el.scrub.max = frames.length - 1;
		resizeCanvas();
		updateInfo();
	} catch (err) {
		if (token === buildToken) setStatus(err.message, true);
	}
}

/** The box the preview and the GIF use: the fit box, or the fit box padded to a square. */
function outBox() {
	return state.shape === "square" ? squareBox(built.box) : built.box;
}

/** Tell the user when a square adds much empty space (a long left/right walk). */
function updateShapeHint() {
	const { width, height } = built.box;
	const wide = state.shape === "square" && width >= height * WIDE_RATIO;
	el.shapeHint.hidden = !wide;
	if (wide) {
		el.shapeHint.textContent =
			"This animation is wide, so the square has a lot of empty space above and below. " +
			"Use a shorter walk for a tighter square.";
	}
}

function updateInfo() {
	if (!built) return;
	const n = built.frames.length;
	const box = outBox();
	const w = box.width * state.zoom, h = box.height * state.zoom;
	setStatus(`${n} frames · ${(n / state.fps).toFixed(1)} s · GIF size ${w} × ${h} px`);
	updateShapeHint();
}

function resizeCanvas() {
	if (!built) return;
	const box = outBox();
	el.canvas.width = box.width * state.zoom;
	el.canvas.height = box.height * state.zoom;
	// Lets the CSS draw a light edge, so the square is visible on the checker.
	el.stage.dataset.shape = state.shape;
	el.stage.style.background = backgroundBase(state.bg);
	updateInfo();
	draw();
}

function draw() {
	if (!built) return;
	const f = built.frames[cur];
	drawFrame(ctx, f, built.imgs[cur], outBox(), state.bg || null, state.zoom);
	el.scrub.value = cur;
	// Show progress on the clip card that plays now.
	let start = 0;
	for (let i = 0; i < f.clipIndex; i++) start += state.clips[i]?.frames ?? 0;
	editor.showProgress(f.clipIndex, (cur - start + 1) / (state.clips[f.clipIndex]?.frames || 1));
}

let last = 0;
function tick(now) {
	requestAnimationFrame(tick);
	if (!playing || !built) return;
	if (now - last < 1000 / state.fps) return;
	last = now;
	cur = (cur + 1) % built.frames.length;
	draw();
}
requestAnimationFrame(tick);

function setPlaying(on) {
	playing = on;
	el.play.setAttribute("aria-pressed", String(on));
	el.play.querySelector("span").textContent = on ? "Pause" : "Play";
}
el.play.addEventListener("click", () => setPlaying(!playing));
el.scrub.addEventListener("input", () => {
	setPlaying(false);
	cur = +el.scrub.value;
	draw();
});

/* ---------- GIF export ---------- */
el.gif.addEventListener("click", async () => {
	el.gif.disabled = true;
	const label = el.gif.querySelector("span");
	const labelHtml = label.innerHTML;
	label.textContent = "Making GIF…";
	try {
		clearTimeout(rebuildTimer);
		building = rebuildFrames();
		await building;
		if (!built) throw new Error(el.status.textContent || "No frames to save.");
		// Let the button text paint before the encoder blocks the page.
		await new Promise((r) => setTimeout(r, 30));
		const blob = renderGif(built.frames, built.imgs, {
			fps: state.fps,
			background: state.bg || null,
			zoom: state.zoom,
			square: state.shape === "square",
		});
		const url = URL.createObjectURL(blob);
		const name = (state.avatar.mode === "user" ? state.avatar.value.trim() : "avatar")
			.replace(/[^\w.-]+/g, "_") || "avatar";
		const file = `habbo-${name}-${Date.now()}.gif`;

		if (el.resultImg.src.startsWith("blob:")) URL.revokeObjectURL(el.resultImg.src);
		el.resultImg.src = url;
		el.resultLink.href = url;
		el.resultLink.download = file;
		el.resultInfo.textContent = `${file} · ${(blob.size / 1024).toFixed(1)} KB`;
		el.result.hidden = false;
		el.resultLink.click();
		el.result.scrollIntoView({ behavior: "smooth", block: "nearest" });
	} catch (err) {
		setStatus(err.message, true);
	} finally {
		el.gif.disabled = false;
		label.innerHTML = labelHtml;
	}
});

/* ---------- Start ---------- */
writeForm();
editor.setModel(state);
building = rebuildFrames();
