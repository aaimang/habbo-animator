/**
 * Habbo Animator – Studio page.
 *
 * Holds the page state (avatar, clips, player options), binds the form,
 * plays the preview and exports the GIF. Frame planning and GIF encoding
 * live in lib/clip-renderer.js and lib/gif-encoder.js.
 */

const STORE_KEY = "habbo-animator:v1";
const MAX_TOTAL_FRAMES = 600;
const DEFAULT_FIGURE = "hr-893-61.hd-180-1.ch-215-96.lg-280-93.sh-290-101.ha-1013-1423";

/** Screen layout of the 8 body directions. null is the centre cell. */
const COMPASS = [
	[6, 7, 0],
	[5, null, 1],
	[4, 3, 2],
];
const DIR_NAMES = ["up right", "right", "down right", "down", "down left", "left", "up left", "up"];
const POSE_NAMES = { stand: "Stand", walk: "Walk", sit: "Sit", lay: "Lay" };
const GESTURE_NAMES = { sml: "smile", sad: "sad", agr: "angry", srp: "surprised", spk: "talk", eyb: "eyes closed" };

/**
 * Example timelines for the "Example" menu.
 * Each example walks back to where it started, so the GIF loops with no jump.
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
};

function defaultState() {
	return {
		avatar: { hotel: "com", mode: "figure", value: DEFAULT_FIGURE, size: "n" },
		fps: 8,
		zoom: 2,
		bg: "",
		selected: 0,
		preset: "hello",
		clips: structuredClone(PRESETS.hello.clips),
	};
}

/** Force saved values back into their valid ranges. */
function cleanClip(c) {
	const int = (v, min, max, d) => (Number.isInteger(v) && v >= min && v <= max ? v : d);
	c.frames = int(c.frames, 1, 240, 16);
	c.body = int(c.body, 0, 7, 2);
	c.headTurn = int(c.headTurn, -1, 1, 0);
	c.tileFrames = int(c.tileFrames, 1, 8, 4);
	c.handItem = int(c.handItem, 0, 9999, 1);
	c.sign = int(c.sign, -1, 17, -1);
	if (!(c.pose in POSE_NAMES)) c.pose = "walk";
	if (!["none", "carry", "drink"].includes(c.hand)) c.hand = "none";
	if (!["none", ...Object.keys(GESTURE_NAMES)].includes(c.gesture)) c.gesture = "none";
	c.move = !!c.move;
	c.wave = !!c.wave;
	return c;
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
	clipTitle: $("#clip-title"),
	moveRow: $("#move-row"),
	move: $("#move"),
	tileFrames: $("#tile-frames"),
	wave: $("#wave"),
	signOn: $("#sign-on"),
	sign: $("#sign"),
	signField: $("#sign-field"),
	handItem: $("#hand-item"),
	handField: $("#hand-item-field"),
	layNote: $("#lay-note"),
	gesture: $("#gesture"),
	head: $("#head"),
	frames: $("#frames"),
	framesSeconds: $("#frames-seconds"),
	compass: $("#compass"),
	canvas: $("#canvas"),
	stage: $("#stage"),
	status: $("#status"),
	play: $("#btn-play"),
	scrub: $("#scrub"),
	fps: $("#fps"),
	zoom: $("#zoom"),
	bg: $("#bg"),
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

/* Build the compass buttons once. */
const compassGrid = document.createElement("div");
compassGrid.className = "compass-grid";
for (const row of COMPASS) {
	for (const dir of row) {
		if (dir === null) {
			const c = document.createElement("span");
			c.className = "center";
			c.id = "compass-center";
			compassGrid.append(c);
			continue;
		}
		const b = document.createElement("button");
		b.type = "button";
		b.dataset.dir = dir;
		b.setAttribute("aria-label", `Face ${DIR_NAMES[dir]} (direction ${dir})`);
		b.title = `${DIR_NAMES[dir]} (${dir})`;
		// Arrow points right at 0 degrees. Direction 1 is right, each step is 45 degrees.
		b.innerHTML = `<svg class="icon" viewBox="0 0 24 24" style="transform:rotate(${(dir - 1) * 45}deg)"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;
		compassGrid.append(b);
	}
}
el.compass.append(compassGrid);

for (const [key, p] of Object.entries(PRESETS)) {
	el.preset.append(new Option(p.label, key));
}
/* ---------- Hand item search box ----------
 * A combobox: type part of a name or an ID ("rose", "#1000", "1000") and pick
 * from the list with the mouse, or with the arrow keys and Enter.
 * Escape or leaving the box keeps the item that was there before.
 */
const handList = $("#hand-list");
/** Text shown in the box for an item ID. */
const handLabel = (id) => (HAND_ITEM_BY_ID.has(id) ? `${handItemName(id)} (#${id})` : `Hand item #${id}`);
/** Items sorted by name, drinkable ones marked. */
const HAND_SORTED = [...HAND_ITEMS]
	.map(([id, , use]) => ({ id, name: handItemName(id), drink: use !== null }))
	.sort((a, b) => a.name.localeCompare(b.name));
let handActive = -1;
let handMatches = [];

/** Items that match the typed text. Names that start with it come first. */
function handFilter(text) {
	const q = text.trim().toLowerCase().replace(/^#/, "");
	if (!q) return HAND_SORTED;
	const byId = /^\d+$/.test(q);
	const starts = [], contains = [];
	for (const it of HAND_SORTED) {
		const n = it.name.toLowerCase();
		if ((byId && String(it.id).startsWith(q)) || n.startsWith(q)) starts.push(it);
		else if (!byId && n.includes(q)) contains.push(it);
	}
	// An exact ID goes to the top.
	const exact = byId ? starts.findIndex((it) => String(it.id) === q) : -1;
	if (exact > 0) starts.unshift(starts.splice(exact, 1)[0]);
	return starts.concat(contains);
}

function handOpen(text) {
	handMatches = handFilter(text);
	handActive = handMatches.length ? 0 : -1;
	handList.innerHTML = "";
	if (!handMatches.length) {
		const li = document.createElement("li");
		li.className = "combo-empty";
		li.textContent = "No hand item matches.";
		handList.append(li);
	}
	handMatches.forEach((it, i) => {
		const li = document.createElement("li");
		li.id = `hand-opt-${it.id}`;
		li.setAttribute("role", "option");
		li.dataset.index = i;
		const name = document.createElement("span");
		name.textContent = it.name;
		const meta = document.createElement("span");
		meta.className = "combo-meta";
		meta.textContent = `#${it.id}${it.drink ? " · drink" : ""}`;
		li.append(name, meta);
		handList.append(li);
	});
	handList.hidden = false;
	el.handItem.setAttribute("aria-expanded", "true");
	handMark();
}

function handClose() {
	handList.hidden = true;
	el.handItem.setAttribute("aria-expanded", "false");
	el.handItem.removeAttribute("aria-activedescendant");
}

/** Mark the active option and keep it in view. */
function handMark() {
	handList.querySelectorAll("[role=option]").forEach((li) => {
		const on = +li.dataset.index === handActive;
		li.setAttribute("aria-selected", String(on));
		if (on) {
			el.handItem.setAttribute("aria-activedescendant", li.id);
			li.scrollIntoView({ block: "nearest" });
		}
	});
}

function handPick(i) {
	const it = handMatches[i];
	if (!it) return;
	clip().handItem = it.id;
	el.handItem.value = handLabel(it.id);
	handClose();
	changed(true);
}

el.handItem.addEventListener("focus", () => {
	el.handItem.select();
	handOpen("");
});
el.handItem.addEventListener("input", () => handOpen(el.handItem.value));
el.handItem.addEventListener("keydown", (e) => {
	if (e.key === "ArrowDown" || e.key === "ArrowUp") {
		e.preventDefault();
		if (handList.hidden) return handOpen(el.handItem.value);
		const n = handMatches.length;
		if (!n) return;
		handActive = (handActive + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
		handMark();
	} else if (e.key === "Enter") {
		e.preventDefault();
		if (!handList.hidden && handActive >= 0) handPick(handActive);
	} else if (e.key === "Escape") {
		el.handItem.value = handLabel(clip().handItem);
		handClose();
	}
});
el.handItem.addEventListener("blur", () => {
	// Leaving without a pick keeps the item that was there before.
	el.handItem.value = handLabel(clip().handItem);
	handClose();
});
// A press anywhere outside the box closes the list. Some presses (for
// example on a clip grip) do not move the focus, so blur alone is not enough.
document.addEventListener("pointerdown", (e) => {
	if (handList.hidden || e.target.closest(".combo")) return;
	el.handItem.value = handLabel(clip().handItem);
	handClose();
});
// pointerdown (not click) so the pick happens before the input loses focus.
handList.addEventListener("pointerdown", (e) => {
	const li = e.target.closest("[role=option]");
	if (!li) return;
	e.preventDefault();
	handPick(+li.dataset.index);
});

for (const [id, name] of Object.entries(SIGNS)) {
	el.sign.append(new Option(/^\d+$/.test(name) ? `Number ${name}` : name, id));
}
const CUSTOM_NOTE = "Your own timeline. Clips play from left to right, and the GIF loops back to the first clip.";

/* ---------- State <-> form ---------- */
const clip = () => state.clips[state.selected];

function avatarSource() {
	return { ...state.avatar, value: state.avatar.value.trim() };
}

/** @param {PageClip} c @returns {Clip} */
function toEngineClip(c) {
	const turn = c.pose === "lay" ? 0 : c.headTurn;
	return { ...c, head: (c.body + turn + 8) % 8 };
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
	el.stage.style.background = state.bg || "";

	const c = clip();
	el.clipTitle.textContent = `Clip ${state.selected + 1} of ${state.clips.length}`;
	document.querySelector(`input[name=pose][value=${c.pose}]`).checked = true;
	el.move.checked = c.move;
	el.tileFrames.value = String(c.tileFrames);
	// Walk and Lay can move. A moving Lay is a roll on the floor.
	const canMove = c.pose === "walk" || c.pose === "lay";
	el.move.disabled = el.tileFrames.disabled = !canMove;
	el.moveRow.setAttribute("aria-disabled", String(!canMove));

	const lay = c.pose === "lay";
	el.layNote.hidden = !lay;
	el.wave.checked = c.wave;
	el.wave.disabled = lay;
	for (const r of document.querySelectorAll("input[name=hand]")) {
		r.checked = c.hand === r.value;
		r.disabled = lay;
	}
	el.signOn.checked = c.sign >= 0;
	el.signOn.disabled = lay;
	// Do not overwrite the box while someone types in it.
	if (document.activeElement !== el.handItem) el.handItem.value = handLabel(c.handItem);
	el.handField.hidden = c.hand === "none" || lay;
	el.sign.value = c.sign < 0 ? 11 : c.sign;
	el.preset.value = state.preset || "";
	el.presetNote.textContent = PRESETS[state.preset]?.note ?? CUSTOM_NOTE;
	el.signField.hidden = c.sign < 0 || lay;

	el.gesture.value = c.gesture;
	el.head.value = c.headTurn === 0 ? "same" : String(c.headTurn);
	el.head.disabled = lay;
	el.frames.value = c.frames;
	el.framesSeconds.textContent = `(${c.frames} frames = ${(c.frames / state.fps).toFixed(2)} s)`;

	for (const b of compassGrid.querySelectorAll("button")) {
		b.setAttribute("aria-pressed", String(+b.dataset.dir === c.body));
	}
	$("#compass-center").textContent = c.body;

	el.clipLeft ??= $("#clip-left");
	el.clipRight ??= $("#clip-right");
	el.clipDelete ??= $("#clip-delete");
	el.clipLeft.disabled = state.selected === 0;
	el.clipRight.disabled = state.selected === state.clips.length - 1;
	el.clipDelete.disabled = state.clips.length === 1;

	renderTimeline();
}

/** One line that says what a clip does. */
function clipSummary(c) {
	const parts = [POSE_NAMES[c.pose]];
	if (c.pose !== "lay") {
		if (c.wave) parts.push("wave");
		if (c.hand !== "none") parts.push(`${c.hand} ${handItemName(c.handItem).toLowerCase()}`);
		if (c.sign >= 0) parts.push(`sign ${SIGNS[c.sign] ?? c.sign}`);
	}
	if (GESTURE_NAMES[c.gesture]) parts.push(GESTURE_NAMES[c.gesture]);
	if (c.pose === "lay" && c.move) parts[0] = "Roll";
	return parts.join(" + ");
}

function renderTimeline() {
	el.timeline.innerHTML = "";
	state.clips.forEach((c, i) => {
		// A card is a list item with a select button and a drag grip.
		const item = document.createElement("div");
		item.className = "clip-item";
		item.setAttribute("role", "listitem");
		item.dataset.index = i;
		const b = document.createElement("button");
		b.type = "button";
		b.className = "clip-card";
		b.setAttribute("aria-current", String(i === state.selected));
		b.innerHTML = `<b>Clip ${i + 1}</b><span></span><span class="hint">${c.frames} frames · faces ${DIR_NAMES[c.body]}${c.pose === "walk" && c.move ? " · moves" : ""}</span><i class="bar"></i>`;
		b.querySelector("span").textContent = clipSummary(c);
		b.addEventListener("click", () => {
			state.selected = i;
			changed(false);
		});
		const grip = document.createElement("span");
		grip.className = "clip-grip";
		grip.title = "Drag to move this clip";
		grip.setAttribute("aria-hidden", "true");
		grip.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg>`;
		grip.addEventListener("pointerdown", (e) => startClipDrag(e, item, i));
		item.append(b, grip);
		el.timeline.append(item);
	});
	const add = document.createElement("button");
	add.type = "button";
	add.className = "clip-card add";
	add.innerHTML = `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Add clip`;
	add.addEventListener("click", () => {
		// A new clip starts from the last clip, so the action continues.
		const last = state.clips[state.clips.length - 1];
		state.clips.push(newClip({ ...structuredClone(last) }));
		state.selected = state.clips.length - 1;
		changed(true);
		add.previousElementSibling?.scrollIntoView({ block: "nearest", inline: "nearest" });
	});
	el.timeline.append(add);
}

/* ---------- Drag to reorder clips ----------
 * Drag a card by its grip. A line shows where the clip will go. Near the
 * edges of the timeline, the timeline scrolls. The arrow buttons in the clip
 * panel do the same with a keyboard.
 */
let clipDrag = null;

/** Index the dragged clip goes to, from the pointer x position. */
function clipDropIndex(x) {
	const items = [...el.timeline.querySelectorAll(".clip-item:not(.dragging)")];
	let to = 0;
	for (const it of items) {
		const r = it.getBoundingClientRect();
		if (x > r.left + r.width / 2) to++;
	}
	return to;
}

function startClipDrag(e, item, from) {
	if (e.button !== 0 || state.clips.length < 2) return;
	e.preventDefault();
	e.target.setPointerCapture?.(e.pointerId);
	const r = item.getBoundingClientRect();
	clipDrag = { item, from, to: from, startX: e.clientX, offsetX: e.clientX - r.left, raf: 0, x: e.clientX };
	item.classList.add("dragging");
	el.timeline.classList.add("is-dragging");
	const move = (ev) => {
		clipDrag.x = ev.clientX;
		item.style.transform = `translateX(${ev.clientX - clipDrag.startX}px)`;
		clipDrag.to = clipDropIndex(ev.clientX);
		el.timeline.querySelectorAll(".clip-item").forEach((it) => it.classList.remove("drop-before", "drop-after"));
		const rest = [...el.timeline.querySelectorAll(".clip-item:not(.dragging)")];
		if (rest[clipDrag.to]) rest[clipDrag.to].classList.add("drop-before");
		else rest[rest.length - 1]?.classList.add("drop-after");
	};
	// Scroll the timeline while the pointer is near one of its edges.
	const autoScroll = () => {
		if (!clipDrag) return;
		const tr = el.timeline.getBoundingClientRect();
		const edge = 40;
		if (clipDrag.x < tr.left + edge) el.timeline.scrollLeft -= 8;
		else if (clipDrag.x > tr.right - edge) el.timeline.scrollLeft += 8;
		clipDrag.raf = requestAnimationFrame(autoScroll);
	};
	clipDrag.raf = requestAnimationFrame(autoScroll);
	const end = () => {
		window.removeEventListener("pointermove", move);
		window.removeEventListener("pointerup", end);
		window.removeEventListener("pointercancel", end);
		cancelAnimationFrame(clipDrag.raf);
		const { from: f, to } = clipDrag;
		clipDrag = null;
		el.timeline.classList.remove("is-dragging");
		if (to !== f) moveClipTo(f, to);
		else renderTimeline();
	};
	window.addEventListener("pointermove", move);
	window.addEventListener("pointerup", end);
	window.addEventListener("pointercancel", end);
}

/** Move a clip from one place to another. The selected clip stays selected. */
function moveClipTo(from, to) {
	const selected = state.clips[state.selected];
	const [c] = state.clips.splice(from, 1);
	state.clips.splice(to, 0, c);
	state.selected = state.clips.indexOf(selected);
	changed(true);
}

/** Clamp a number input to an integer range. */
const intIn = (v, min, max, fallback) => {
	const n = Math.round(Number(v));
	return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

function readForm(target) {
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

	const c = clip();
	c.pose = document.querySelector("input[name=pose]:checked").value;
	c.move = el.move.checked;
	c.tileFrames = +el.tileFrames.value;
	c.wave = el.wave.checked;
	if (target?.name === "hand") {
		// Carry and drink use the same hand, so only one can be on.
		c.hand = target.checked ? target.value : "none";
	}
	c.sign = el.signOn.checked ? intIn(el.sign.value, 0, 17, 11) : -1;
	c.gesture = el.gesture.value;
	c.headTurn = el.head.value === "same" ? 0 : +el.head.value;
	c.frames = intIn(el.frames.value, 1, 240, c.frames);
}

$(".side").addEventListener("input", (e) => {
	// The hand item box changes the clip only when an item is picked.
	if (e.target === el.handItem) return;
	// Wait for the user to stop typing a name before new image requests.
	readForm(e.target);
	// A new avatar keeps the example. Only clip edits make the timeline your own.
	const avatarField = [el.hotel, el.size, el.value].includes(e.target) || e.target.name === "mode";
	changed(true, e.target === el.value ? 600 : 150, avatarField);
});
el.value.addEventListener("change", () => changed(true, 0, true));
for (const s of [el.fps, el.zoom, el.bg]) {
	s.addEventListener("change", () => {
		readForm();
		changed(false);
		resizeCanvas();
	});
}

compassGrid.addEventListener("click", (e) => {
	const b = e.target.closest("button[data-dir]");
	if (!b) return;
	clip().body = +b.dataset.dir;
	changed(true);
});

$("#clip-left").addEventListener("click", () => moveClip(-1));
$("#clip-right").addEventListener("click", () => moveClip(1));
$("#clip-copy").addEventListener("click", () => {
	state.clips.splice(state.selected + 1, 0, newClip(structuredClone(clip())));
	state.selected++;
	changed(true);
});
$("#clip-delete").addEventListener("click", () => {
	if (state.clips.length === 1) return;
	state.clips.splice(state.selected, 1);
	state.selected = Math.min(state.selected, state.clips.length - 1);
	changed(true);
});
function moveClip(step) {
	const i = state.selected, j = i + step;
	if (j < 0 || j >= state.clips.length) return;
	[state.clips[i], state.clips[j]] = [state.clips[j], state.clips[i]];
	state.selected = j;
	changed(true);
}

el.preset.addEventListener("change", () => {
	const p = PRESETS[el.preset.value];
	if (!p) return;
	state.clips = structuredClone(p.clips).map((c) => newClip(c));
	state.selected = 0;
	state.preset = el.preset.value;
	changed(true, 150, true);
});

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
		cur = Math.min(cur, frames.length - 1);
		el.scrub.max = frames.length - 1;
		resizeCanvas();
		updateInfo();
	} catch (err) {
		if (token === buildToken) setStatus(err.message, true);
	}
}

function updateInfo() {
	if (!built) return;
	const n = built.frames.length;
	const w = built.box.width * state.zoom, h = built.box.height * state.zoom;
	setStatus(`${n} frames · ${(n / state.fps).toFixed(1)} s · GIF size ${w} × ${h} px`);
}

function resizeCanvas() {
	if (!built) return;
	el.canvas.width = built.box.width * state.zoom;
	el.canvas.height = built.box.height * state.zoom;
	el.stage.style.background = state.bg || "";
	updateInfo();
	draw();
}

function draw() {
	if (!built) return;
	const f = built.frames[cur];
	drawFrame(ctx, f, built.imgs[cur], built.box, state.bg || null, state.zoom);
	el.scrub.value = cur;
	// Show progress on the clip card that plays now.
	const cards = el.timeline.querySelectorAll(".clip-card:not(.add)");
	let start = 0;
	for (let i = 0; i < f.clipIndex; i++) start += state.clips[i]?.frames ?? 0;
	cards.forEach((card, i) => {
		const bar = card.querySelector(".bar");
		if (!bar) return;
		bar.style.width = i === f.clipIndex
			? `${((cur - start + 1) / (state.clips[i]?.frames || 1)) * 100}%`
			: "0";
	});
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
building = rebuildFrames();
