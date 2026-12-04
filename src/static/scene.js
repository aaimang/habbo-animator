/**
 * Group scene page.
 *
 * Holds the scene state (actors, look options), binds the form, plays the
 * preview and exports the GIF. Planning and drawing live in
 * lib/scene-renderer.js. Example scenes live in lib/scene-examples.js.
 */

const SCENE_STORE_KEY = "habbo-animator:scene:v1";
/** Key of the One avatar page state, read by "Add my One-avatar timeline". */
const SINGLE_STORE_KEY = "habbo-animator:v1";
const MAX_ACTORS = 10;
const MAX_SCENE_FRAMES = 400;
/** Floor tile colours from the page palette (white, cream, navy). */
const FLOOR_LOOK = { a: "#ffffff", b: "#FDF0D5", line: "#003049" };

/** @returns {object} The scene state for an example. */
function exampleState(key) {
	return {
		example: key,
		hotel: "com",
		fps: 8,
		zoom: 2,
		// A scene can set its own background and floor (lib/scene-examples.js).
		bg: SCENES[key].bg ?? "#669BBC",
		floor: SCENES[key].floor ?? "tiles",
		size: "n",
		actors: structuredClone(SCENES[key].actors),
	};
}

/** Pick the start state: ?example= in the URL, then the saved state, then the first example. */
function loadSceneState() {
	const fromUrl = new URLSearchParams(location.search).get("example");
	if (fromUrl && SCENES[fromUrl]) return exampleState(fromUrl);
	try {
		const s = JSON.parse(localStorage.getItem(SCENE_STORE_KEY));
		if (s && Array.isArray(s.actors) && s.actors.length) {
			s.actors = s.actors.slice(0, MAX_ACTORS).map(cleanActor).filter(Boolean);
			if (s.actors.length) return { ...exampleState(Object.keys(SCENES)[0]), ...s, actors: s.actors };
		}
	} catch {
		// Bad saved data: start from an example.
	}
	return exampleState(Object.keys(SCENES)[0]);
}

/** Force a saved actor back into a valid shape, or null. */
function cleanActor(a) {
	if (!a || !Array.isArray(a.clips) || !a.clips.length) return null;
	const num = (v, d) => (Number.isFinite(v) ? Math.max(-20, Math.min(20, v)) : d);
	return {
		name: String(a.name ?? "Avatar").slice(0, 40),
		mode: a.mode === "user" ? "user" : "figure",
		value: String(a.value ?? ""),
		tile: [num(a.tile?.[0], 0), num(a.tile?.[1], 0)],
		clips: a.clips.map((c) => newClip(c)),
	};
}

const scene = loadSceneState();
const saveScene = () => localStorage.setItem(SCENE_STORE_KEY, JSON.stringify(scene));
// An example link opens the example once. Save it and drop ?example= from the
// address, so a reload keeps the user's edits instead of the example again.
if (new URLSearchParams(location.search).has("example")) {
	saveScene();
	history.replaceState(null, "", location.pathname + location.hash);
}

/* ---------- DOM ---------- */
const q = (sel) => document.querySelector(sel);
const ui = {
	example: q("#example"),
	note: q("#example-note"),
	hotel: q("#hotel"),
	actors: q("#actors"),
	fps: q("#fps"),
	zoom: q("#zoom"),
	bg: q("#bg"),
	floor: q("#floor"),
	size: q("#size"),
	canvas: q("#canvas"),
	stage: q("#stage"),
	status: q("#status"),
	play: q("#btn-play"),
	scrub: q("#scrub"),
	gif: q("#btn-gif"),
	result: q("#result"),
	resultImg: q("#result-img"),
	resultLink: q("#result-link"),
	resultInfo: q("#result-info"),
};
const sctx = ui.canvas.getContext("2d");
/* Fit or 100% preview (lib/preview-size.js). Scenes are wide, so Fit is mostly limited by
   the width; the height limit keeps the controls on screen on a phone turned sideways. */
bindPreviewSize({
	stage: ui.stage,
	canvas: ui.canvas,
	mount: q("#preview-size"),
	maxHeight: () => innerHeight * 0.7,
});

for (const [key, s] of Object.entries(SCENES)) ui.example.append(new Option(s.label, key));
ui.example.append(new Option("Your own scene", ""));

/** How long one actor's timeline is, in frames. */
const actorFrames = (a) => a.clips.reduce((n, c) => n + c.frames, 0);

function writeSceneForm() {
	ui.example.value = scene.example in SCENES ? scene.example : "";
	ui.note.textContent = SCENES[scene.example]?.note
		?? "Your own scene. Actors that end sooner keep their last pose until the longest one ends.";
	ui.hotel.value = scene.hotel;
	ui.fps.value = scene.fps;
	ui.zoom.value = scene.zoom;
	ui.bg.value = scene.bg;
	ui.floor.value = scene.floor;
	ui.size.value = scene.size;
	ui.stage.style.background = backgroundBase(scene.bg);
	renderActors();
}

/** Build the actor cards. Text goes in with textContent, never as HTML. */
function renderActors() {
	if (tracksView) tracks.render();
	ui.actors.innerHTML = "";
	scene.actors.forEach((a, i) => {
		const li = document.createElement("li");
		li.className = "actor-card";
		li.innerHTML = `
			<div class="actor-head">
				<button type="button" class="actor-grip" data-act="grip" data-tip="Drag up or down to change the order. Arrow keys work too">
					<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg>
				</button>
				<span class="actor-num"></span>
				<div class="field actor-name-field">
					<label class="visually-hidden">Avatar name</label>
					<input data-field="name" maxlength="40" autocomplete="off" spellcheck="false">
				</div>
				<button type="button" class="btn btn-icon btn-danger" data-act="remove" data-tip="Remove this avatar from the scene">
					<svg class="icon" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>
				</button>
			</div>
			<div class="actor-actions">
				<p class="hint actor-meta"></p>
				<div class="actor-buttons">
					<button type="button" class="btn btn-icon" data-act="copy" data-tip="Copy the actions of this avatar">
						<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>
					</button>
					<button type="button" class="btn btn-icon" data-act="paste">
						<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6v3H9zM9 5H6a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-3M9 13h6M9 17h4"/></svg>
					</button>
					<button type="button" class="btn" data-act="edit" data-tip="Change what this avatar does"><svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>Edit actions</button>
				</div>
			</div>
			<div class="field-row">
				<div class="field">
					<label>Look up by</label>
					<select data-field="mode">
						<option value="figure">Figure code</option>
						<option value="user">Habbo name</option>
					</select>
				</div>
				<div class="field">
					<label>Start tile (x, y)</label>
					<div class="tile-inputs">
						<input type="number" data-field="tx" min="-20" max="20" inputmode="numeric" aria-label="Start tile x">
						<input type="number" data-field="ty" min="-20" max="20" inputmode="numeric" aria-label="Start tile y">
					</div>
				</div>
			</div>
			<div class="field">
				<label></label>
				<input data-field="value" autocomplete="off" spellcheck="false">
			</div>`;
		li.querySelector(".actor-num").textContent = `${i + 1}.`;
		const nameInput = li.querySelector("[data-field=name]");
		nameInput.id = `actor-${i}-name`;
		nameInput.previousElementSibling.htmlFor = nameInput.id;
		nameInput.value = a.name;
		nameInput.placeholder = `Avatar ${i + 1}`;
		li.querySelector("[data-act=remove]").setAttribute("aria-label", `Remove ${a.name || `avatar ${i + 1}`}`);
		li.querySelector("[data-act=grip]").setAttribute("aria-label", `Move ${a.name || `avatar ${i + 1}`}, number ${i + 1} of ${scene.actors.length}. Use Arrow Up or Arrow Down`);
		li.querySelector(".actor-meta").textContent = `${actorFrames(a)} frames · ${a.clips.length} clips`;
		li.querySelector("[data-act=edit]").setAttribute("aria-label", `Edit actions of ${a.name || `avatar ${i + 1}`}`);
		li.querySelector("[data-act=copy]").setAttribute("aria-label", `Copy the actions of ${a.name || `avatar ${i + 1}`}`);
		setPasteButton(li.querySelector("[data-act=paste]"), a.name || `avatar ${i + 1}`);
		const id = `actor-${i}`;
		const labels = li.querySelectorAll(".field-row label, .field-row + .field label");
		const mode = li.querySelector("[data-field=mode]");
		const value = li.querySelector("[data-field=value]");
		mode.id = `${id}-mode`; labels[0].htmlFor = mode.id;
		const tx = li.querySelector("[data-field=tx]");
		tx.id = `${id}-tx`; labels[1].htmlFor = tx.id;
		value.id = `${id}-value`; labels[2].htmlFor = value.id;
		labels[2].textContent = a.mode === "user" ? "Habbo name" : "Figure code";
		value.placeholder = a.mode === "user" ? "for example: alynva" : "hr-893-61.hd-180-1…";
		mode.value = a.mode;
		value.value = a.value;
		tx.value = a.tile[0];
		li.querySelector("[data-field=ty]").value = a.tile[1];
		li.dataset.index = i;
		ui.actors.append(li);
	});
	q("#add-mine").disabled = q("#add-idle").disabled = scene.actors.length >= MAX_ACTORS;
	if (markedActor >= 0) markActorCard(markedActor);
	wardrobeTarget();
}

ui.actors.addEventListener("input", (e) => {
	const li = e.target.closest(".actor-card");
	if (!li) return;
	const a = scene.actors[+li.dataset.index];
	const f = e.target.dataset.field;
	if (f === "name") {
		// A new name changes no frames: save it and update the remove button label only.
		a.name = e.target.value.slice(0, 40);
		li.querySelector("[data-act=remove]").setAttribute("aria-label", `Remove ${a.name || "this avatar"}`);
		li.querySelector("[data-act=edit]").setAttribute("aria-label", `Edit actions of ${a.name || "this avatar"}`);
		saveScene();
		wardrobeTarget();
		return;
	}
	if (f === "mode") {
		a.mode = e.target.value;
		a.value = "";
		sceneChanged(true, 0, true);
		return;
	}
	if (f === "value") a.value = e.target.value;
	if (f === "tx" || f === "ty") {
		const n = Math.round(Number(e.target.value));
		if (!Number.isFinite(n)) return;
		a.tile[f === "tx" ? 0 : 1] = Math.max(-20, Math.min(20, n));
	}
	scene.example = "";
	sceneChanged(true, f === "value" ? 600 : 200, false);
});
/* ---------- Reorder the avatars ----------
 * Drag a card by its grip. A red line shows where the avatar will go. Near
 * the top or bottom of the window, the page scrolls. Arrow Up / Down on the
 * grip do the same with a keyboard.
 */
/**
 * Move avatar from -> to, and keep the wardrobe target on the same avatar.
 * @param {number} from
 * @param {number} to
 */
function moveActor(from, to) {
	if (from === to || to < 0 || to >= scene.actors.length) return;
	const [a] = scene.actors.splice(from, 1);
	scene.actors.splice(to, 0, a);
	const follow = (i) => (i === from ? to : i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i);
	if (lastActor >= 0) lastActor = follow(lastActor);
	if (markedActor >= 0) markedActor = follow(markedActor);
	scene.example = "";
	sceneChanged(true, 0, true);
}

/** Index the dragged card goes to, from the pointer y position. */
function actorDropIndex(y) {
	let to = 0;
	for (const it of ui.actors.querySelectorAll(".actor-card:not(.dragging)")) {
		const r = it.getBoundingClientRect();
		if (y > r.top + r.height / 2) to++;
	}
	return to;
}

ui.actors.addEventListener("pointerdown", (e) => {
	const grip = e.target.closest("[data-act=grip]");
	if (!grip || e.button !== 0 || scene.actors.length < 2) return;
	e.preventDefault();
	grip.setPointerCapture?.(e.pointerId);
	const item = grip.closest(".actor-card");
	const from = +item.dataset.index;
	const d = { to: from, startY: e.clientY, y: e.clientY, raf: 0 };
	item.classList.add("dragging");
	ui.actors.classList.add("is-dragging");
	const move = (ev) => {
		d.y = ev.clientY;
		item.style.transform = `translateY(${ev.clientY - d.startY + (window.scrollY - d.scroll0)}px)`;
		d.to = actorDropIndex(ev.clientY);
		ui.actors.querySelectorAll(".actor-card").forEach((it) => it.classList.remove("drop-before", "drop-after"));
		const rest = [...ui.actors.querySelectorAll(".actor-card:not(.dragging)")];
		if (rest[d.to]) rest[d.to].classList.add("drop-before");
		else rest[rest.length - 1]?.classList.add("drop-after");
	};
	d.scroll0 = window.scrollY;
	// Scroll the page while the pointer is near the top or bottom of the window.
	const autoScroll = () => {
		const top = q(".topbar")?.getBoundingClientRect().bottom ?? 0;
		if (d.y < top + 40) window.scrollBy(0, -10);
		else if (d.y > window.innerHeight - 40) window.scrollBy(0, 10);
		d.raf = requestAnimationFrame(autoScroll);
	};
	d.raf = requestAnimationFrame(autoScroll);
	const end = (ev) => {
		window.removeEventListener("pointermove", move);
		window.removeEventListener("pointerup", end);
		window.removeEventListener("pointercancel", end);
		cancelAnimationFrame(d.raf);
		ui.actors.classList.remove("is-dragging");
		if (ev.type === "pointerup" && d.to !== from) moveActor(from, d.to);
		else renderActors();
	};
	window.addEventListener("pointermove", move);
	window.addEventListener("pointerup", end);
	window.addEventListener("pointercancel", end);
});

ui.actors.addEventListener("keydown", (e) => {
	const grip = e.target.closest("[data-act=grip]");
	if (!grip || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
	e.preventDefault();
	const from = +grip.closest(".actor-card").dataset.index;
	const to = from + (e.key === "ArrowUp" ? -1 : 1);
	if (to < 0 || to >= scene.actors.length) return;
	moveActor(from, to);
	// The cards were built again: keep the focus on the moved avatar's grip.
	ui.actors.querySelector(`.actor-card[data-index="${to}"] [data-act=grip]`)?.focus();
});

/* ---------- Wardrobe (static/wardrobe.js) ----------
 * The wardrobe uses the avatar that the user touched last. With no such
 * avatar it asks which one.
 */
let lastActor = -1;
/** Avatar card that the open wardrobe highlights, or -1. */
let markedActor = -1;
/** Tell the wardrobe that the avatars or the active avatar changed. */
const wardrobeTarget = () => document.dispatchEvent(new Event("wardrobe:target"));
/** A click anywhere on a card (or keyboard focus in it) makes that avatar the wardrobe target. */
function pickActorCard(e) {
	const li = e.target.closest(".actor-card");
	if (!li || +li.dataset.index === lastActor) return;
	lastActor = +li.dataset.index;
	wardrobeTarget();
}
ui.actors.addEventListener("pointerdown", pickActorCard);
ui.actors.addEventListener("focusin", pickActorCard);
/** Put the highlight on card i (and take it off the others). The cards are built again often. */
function markActorCard(i) {
	markedActor = i;
	ui.actors.querySelectorAll(".actor-card").forEach((li) => {
		li.classList.toggle("is-look-target", +li.dataset.index === i);
	});
}
window.WARDROBE_HOST = {
	targets: () => scene.actors.map((a, i) => a.name || `Avatar ${i + 1}`),
	active: () => (lastActor < scene.actors.length ? lastActor : -1),
	setActive(i) {
		lastActor = i;
		wardrobeTarget();
	},
	mark: markActorCard,
	source: (i) => ({ hotel: scene.hotel, mode: scene.actors[i].mode, value: scene.actors[i].value.trim() }),
	apply(i, figure) {
		const a = scene.actors[i];
		a.mode = "figure";
		a.value = figure;
		scene.example = "";
		sceneChanged(true, 0, true);
		// Show which avatar got the look.
		const li = ui.actors.querySelector(`.actor-card[data-index="${i}"]`);
		if (li) {
			li.scrollIntoView({ block: "nearest", behavior: "smooth" });
			li.classList.remove("is-look-flash");
			void li.offsetWidth;
			li.classList.add("is-look-flash");
		}
	},
};

/* ---------- Copy and paste actions ----------
 * Copy keeps one avatar's clips. Paste puts a copy of them on another avatar,
 * so both do the same thing; then only the start tile or a few frames need a
 * change. The copy stays for this browser tab (sessionStorage). A paste can
 * be undone for UNDO_PASTE_MS.
 */
const COPY_KEY = "habbo-animator:scene:copied-actions";
const UNDO_PASTE_MS = 20000;
/** @type {{ from: string, clips: PageClip[] } | null} */
let copiedActions = (() => {
	try {
		const c = JSON.parse(sessionStorage.getItem(COPY_KEY));
		if (c && Array.isArray(c.clips) && c.clips.length) {
			return { from: String(c.from ?? "an avatar").slice(0, 40), clips: c.clips.slice(0, 600).map((x) => cleanClip(newClip(x))) };
		}
	} catch {
		// No copy, or bad data: start empty.
	}
	return null;
})();
const actorMsg = q("#actor-msg");
let undoPasteTimer = 0;

/** Paste button state and label for one card. */
function setPasteButton(btn, name) {
	btn.disabled = !copiedActions;
	btn.dataset.tip = copiedActions
		? `Paste the actions of ${copiedActions.from} here (${copiedActions.clips.length} clips). This replaces the actions of ${name}`
		: "Copy the actions of an avatar first, then paste them here";
	btn.setAttribute("aria-label", copiedActions ? `Paste the actions of ${copiedActions.from} on ${name}` : `Paste actions on ${name} (nothing copied yet)`);
}

/** Show a message under the avatar list, with an optional Undo button. */
function showActorMsg(text, undo) {
	clearTimeout(undoPasteTimer);
	actorMsg.replaceChildren(document.createTextNode(text));
	if (undo) {
		const b = document.createElement("button");
		b.type = "button";
		b.className = "link-btn";
		b.textContent = "Undo";
		b.addEventListener("click", () => { undo(); showActorMsg("Paste undone."); });
		actorMsg.append(" ", b);
	}
	actorMsg.hidden = false;
	undoPasteTimer = setTimeout(() => { actorMsg.hidden = true; actorMsg.replaceChildren(); }, UNDO_PASTE_MS);
}

function copyActions(i) {
	const a = scene.actors[i];
	copiedActions = { from: a.name || `avatar ${i + 1}`, clips: structuredClone(a.clips) };
	try { sessionStorage.setItem(COPY_KEY, JSON.stringify(copiedActions)); } catch { /* full: keep it in memory */ }
	ui.actors.querySelectorAll(".actor-card").forEach((li) => {
		const k = +li.dataset.index;
		setPasteButton(li.querySelector("[data-act=paste]"), scene.actors[k].name || `avatar ${k + 1}`);
	});
	showActorMsg(`Copied ${a.clips.length} clips from ${copiedActions.from}. Click the paste button on another avatar.`);
}

function pasteActions(i) {
	if (!copiedActions) return;
	const a = scene.actors[i];
	const before = a.clips;
	a.clips = structuredClone(copiedActions.clips);
	scene.example = "";
	sceneChanged(true, 0, true);
	flashActorCard(i);
	showActorMsg(`Pasted ${a.clips.length} clips on ${a.name || `avatar ${i + 1}`}.`, () => {
		// The avatar may have moved in the list since the paste: find it again.
		if (!scene.actors.includes(a)) return;
		a.clips = before;
		sceneChanged(true, 0, true);
	});
}

/** Flash a card for a moment, so the user sees which avatar changed. */
function flashActorCard(i) {
	const li = ui.actors.querySelector(`.actor-card[data-index="${i}"]`);
	if (!li) return;
	li.classList.remove("is-look-flash");
	void li.offsetWidth;
	li.classList.add("is-look-flash");
}

ui.actors.addEventListener("click", (e) => {
	const copy = e.target.closest("[data-act=copy]");
	if (copy) {
		copyActions(+copy.closest(".actor-card").dataset.index);
		return;
	}
	const paste = e.target.closest("[data-act=paste]");
	if (paste) {
		pasteActions(+paste.closest(".actor-card").dataset.index);
		return;
	}
	const edit = e.target.closest("[data-act=edit]");
	if (edit) {
		openActorEditor(+edit.closest(".actor-card").dataset.index);
		return;
	}
	const b = e.target.closest("[data-act=remove]");
	if (!b) return;
	if (scene.actors.length === 1) {
		setSceneStatus("A scene needs at least one avatar.", true);
		return;
	}
	scene.actors.splice(+b.closest(".actor-card").dataset.index, 1);
	lastActor = -1;
	scene.example = "";
	sceneChanged(true, 0, true);
});

/* ---------- Edit the actions of one avatar ----------
 * "Edit actions" puts the shared clip editor (lib/clip-editor.js) in place of
 * the scene panel. The preview still plays the whole scene, so actions can be
 * timed against the other avatars. "Done" shows the avatar list again.
 */
const actorEditorPanel = q("#actor-editor");
const scenePanel = q("#scene-panel");
let editing = -1;

const actorEditor = new ClipEditor({
	form: q("#actor-clip-form"),
	timeline: q("#actor-timeline"),
	prefix: "actor",
	getFps: () => scene.fps,
	onSeek: (f) => seekScene(f),
	onChange: (rebuild) => {
		if (!rebuild) return;
		// An edit makes the scene your own, no longer the example.
		scene.example = "";
		sceneChanged(true, 150, false);
		updateActorEditorInfo();
	},
});

/** Show one frame of the scene in the preview and pause. */
function seekScene(f) {
	setScenePlaying(false);
	sCur = sBuilt ? Math.min(f, sBuilt.plan.length - 1) : f;
	drawSceneNow();
}

/* ---------- Tracks: one timeline row for each avatar (lib/timeline-editor.js) ----------
 * "Cards" shows the avatar cards. "Tracks" hides them and shows every avatar's
 * clips on one ruler under the preview.
 */
const SCENE_VIEW_KEY = "habbo-animator:scene:view";
/** Avatars hidden in the preview with the eye button. Not saved, and never left out of the GIF. */
const hiddenActors = new WeakSet();
const tracksPanel = q("#tracks-panel");
const tracks = new TrackEditor({
	root: q("#tracks"),
	getActors: () => scene.actors,
	getFps: () => scene.fps,
	onSeek: (f) => seekScene(f),
	onChange: () => {
		scene.example = "";
		sceneChanged(true, 150, true);
	},
	onOpen: (i, k) => {
		scene.actors[i].selected = k;
		openActorEditor(i);
	},
	isHidden: (i) => hiddenActors.has(scene.actors[i]),
	onToggleHide: (i) => {
		const a = scene.actors[i];
		if (!a) return;
		if (hiddenActors.has(a)) hiddenActors.delete(a);
		else hiddenActors.add(a);
		drawSceneNow();
	},
});
let tracksView = localStorage.getItem(SCENE_VIEW_KEY) === "tracks";
const actorView = tlViewSwitch(["Cards", "Tracks"], (on) => {
	tracksView = on;
	localStorage.setItem(SCENE_VIEW_KEY, on ? "tracks" : "cards");
	showSceneView();
	if (on) tracksPanel.scrollIntoView({ block: "nearest", behavior: "smooth" });
});
q("#actor-view").append(actorView.root);

function showSceneView() {
	actorView.set(tracksView);
	ui.actors.hidden = tracksView;
	q("#actors-hint").hidden = tracksView;
	q("#tracks-note").hidden = !tracksView;
	tracksPanel.hidden = !tracksView;
	if (tracksView) tracks.render();
}

function updateActorEditorInfo() {
	const a = scene.actors[editing];
	if (!a) return;
	const own = actorFrames(a);
	const longest = Math.max(...scene.actors.map(actorFrames));
	let text = `${own} frames (${(own / scene.fps).toFixed(1)} s). The scene is ${longest} frames long.`;
	if (own < longest) {
		text += ` This avatar keeps its last pose for the last ${longest - own} frames.`;
	} else {
		const shortest = Math.min(...scene.actors.map(actorFrames));
		if (shortest < own) text += ` This avatar is the longest: shorter avatars keep their last pose until it ends.`;
	}
	q("#actor-editor-info").textContent = text;
}

function openActorEditor(i) {
	const a = scene.actors[i];
	if (!a) return;
	editing = i;
	// Looks from the wardrobe go to the avatar that is open in the editor.
	lastActor = i;
	wardrobeTarget();
	q("#h-actor-editor").textContent = `Actions of ${a.name || `avatar ${i + 1}`}`;
	actorEditor.setModel(a);
	updateActorEditorInfo();
	scenePanel.hidden = true;
	actorEditorPanel.hidden = false;
	actorEditorPanel.scrollIntoView({ block: "nearest" });
	q("#actor-editor-done").focus();
}

function closeActorEditor() {
	const i = editing;
	editing = -1;
	actorEditorPanel.hidden = true;
	scenePanel.hidden = false;
	// The cards show new frame and clip counts.
	writeSceneForm();
	ui.actors.querySelectorAll("[data-act=edit]")[i]?.focus();
}
q("#actor-editor-done").addEventListener("click", closeActorEditor);

/** Progress bar on the clip that the edited avatar plays now. */
function showActorProgress() {
	if (editing < 0) return;
	const clips = scene.actors[editing]?.clips;
	if (!clips) return;
	let j = Math.min(sCur, actorFrames(scene.actors[editing]) - 1);
	for (let k = 0; k < clips.length; k++) {
		if (j < clips[k].frames) return actorEditor.showProgress(k, (j + 1) / clips[k].frames);
		j -= clips[k].frames;
	}
}

ui.example.addEventListener("change", () => {
	lastActor = -1;
	if (!SCENES[ui.example.value]) return;
	const ex = SCENES[ui.example.value];
	// Keep the page settings, except a background or floor that the scene sets itself.
	const keep = { fps: scene.fps, zoom: scene.zoom, bg: ex.bg ?? scene.bg, floor: ex.floor ?? scene.floor, size: scene.size, hotel: scene.hotel };
	Object.assign(scene, exampleState(ui.example.value), keep);
	sceneChanged(true, 0, true);
	resizeSceneCanvas();
});
ui.hotel.addEventListener("change", () => {
	scene.hotel = ui.hotel.value;
	sceneChanged(true, 0, false);
});
for (const [el, key, rebuild] of [[ui.fps, "fps", false], [ui.zoom, "zoom", false], [ui.bg, "bg", false], [ui.floor, "floor", false], [ui.size, "size", true]]) {
	el.addEventListener("change", () => {
		scene[key] = key === "fps" || key === "zoom" ? +el.value : el.value;
		sceneChanged(rebuild, 0, false);
		if (!rebuild) resizeSceneCanvas();
	});
}

/** A free start tile next to the actors already in the scene. */
function freeTile() {
	const used = new Set(scene.actors.map((a) => a.tile.join(",")));
	for (let r = 0; r < 10; r++) {
		for (const t of [[r, -1], [-1, r], [r, 2], [2, r]]) {
			if (!used.has(t.join(","))) return t;
		}
	}
	return [0, 0];
}

q("#add-mine").addEventListener("click", () => {
	let saved = null;
	try { saved = JSON.parse(localStorage.getItem(SINGLE_STORE_KEY)); } catch { /* none */ }
	if (!saved?.clips?.length) {
		setSceneStatus("No timeline found. Make one on the One avatar page first.", true);
		return;
	}
	const a = cleanActor({
		name: "My timeline",
		mode: saved.avatar?.mode,
		value: saved.avatar?.value ?? "",
		tile: freeTile(),
		clips: saved.clips,
	});
	scene.actors.push(a);
	scene.example = "";
	sceneChanged(true, 0, true);
});
q("#add-idle").addEventListener("click", () => {
	const figures = Object.values(FIGURES);
	scene.actors.push({
		name: "Standing avatar",
		mode: "figure",
		value: figures[scene.actors.length % figures.length],
		tile: freeTile(),
		clips: [stand(3, 12, { gesture: "sml" }), blink("stand", 3), stand(3, 11, { gesture: "sml" })],
	});
	scene.example = "";
	sceneChanged(true, 0, true);
});

/* ---------- Preset file (lib/preset-file.js) ---------- */
bindPresetButtons({
	save: q("#preset-save"),
	open: q("#preset-open"),
	input: q("#preset-input"),
	msg: q("#preset-msg"),
	build: () => buildPreset({
		kind: "scene",
		name: SCENES[scene.example]?.label ?? "My scene",
		settings: { hotel: scene.hotel, size: scene.size, fps: scene.fps, zoom: scene.zoom, bg: scene.bg, floor: scene.floor },
		actors: scene.actors.map((a) => ({ name: a.name, mode: a.mode, value: a.value.trim(), tile: a.tile, clips: a.clips })),
	}),
	apply(p, fileName) {
		// A drop can come while the actions of an avatar are open: go back to the scene.
		if (editing >= 0) closeActorEditor();
		lastActor = -1;
		// A One avatar file adds one avatar to this scene; a scene file replaces the scene.
		if (p.kind === "avatar") {
			if (scene.actors.length >= MAX_ACTORS) {
				throw new Error(`The scene has ${MAX_ACTORS} avatars already. Remove one first.`);
			}
			const a = p.actors[0];
			scene.actors.push({ ...a, name: a.name === "Your avatar" ? "My timeline" : a.name, tile: freeTile() });
			scene.example = "";
			sceneChanged(true, 0, true);
			return `Added the avatar from "${fileName}" (${a.clips.length} clips) to the scene.`;
		}
		const s = p.settings;
		scene.hotel = presetOption(ui.hotel, s.hotel, scene.hotel);
		scene.size = presetOption(ui.size, s.size, scene.size);
		scene.fps = +presetOption(ui.fps, s.fps, scene.fps);
		scene.zoom = +presetOption(ui.zoom, s.zoom, scene.zoom);
		scene.bg = presetOption(ui.bg, s.bg, scene.bg);
		scene.floor = presetOption(ui.floor, s.floor, scene.floor);
		scene.actors = [];
		// Avatars with no start tile in the file get a free tile next to the others.
		for (const a of p.actors) scene.actors.push({ ...a, tile: a.tile ?? freeTile() });
		scene.example = "";
		sceneChanged(true, 0, true);
		resizeSceneCanvas();
		return `Opened "${fileName}": ${p.actors.length} avatars.`;
	},
});

/* ---------- Preview ---------- */
let sBuilt = null;
let sToken = 0;
let sTimer = 0;
let sCur = 0;
let sPlaying = true;

function setSceneStatus(text, isError = false) {
	ui.status.textContent = text;
	ui.status.classList.toggle("error", isError);
}

/**
 * Call after any change.
 * @param {boolean} rebuild True when frames change and images must load.
 * @param {number} wait Debounce time in ms.
 * @param {boolean} redrawCards True when the actor cards must be built again.
 */
function sceneChanged(rebuild, wait = 150, redrawCards = true) {
	saveScene();
	if (tracksView && !redrawCards) tracks.render();
	if (redrawCards) writeSceneForm();
	else {
		ui.example.value = scene.example in SCENES ? scene.example : "";
		ui.note.textContent = SCENES[scene.example]?.note
			?? "Your own scene. Actors that end sooner keep their last pose until the longest one ends.";
		ui.stage.style.background = backgroundBase(scene.bg);
	}
	if (!rebuild) return;
	clearTimeout(sTimer);
	sTimer = setTimeout(rebuildScene, wait);
}

/** Look options for drawing. */
const sceneLook = () => ({
	background: scene.bg || null,
	floor: scene.floor ? FLOOR_LOOK : null,
	zoom: scene.zoom,
	fps: scene.fps,
});

async function rebuildScene() {
	const token = ++sToken;
	const empty = scene.actors.findIndex((a) => !a.value.trim());
	if (empty >= 0) {
		setSceneStatus(`Avatar ${empty + 1} needs a ${scene.actors[empty].mode === "user" ? "Habbo name" : "figure code"}.`, true);
		return;
	}
	const plan = planScene(scene.actors, { hotel: scene.hotel, size: scene.size });
	if (plan.length > MAX_SCENE_FRAMES) {
		setSceneStatus(`The scene has ${plan.length} frames. Use ${MAX_SCENE_FRAMES} or fewer.`, true);
		return;
	}
	setSceneStatus("Loading avatar images…");
	try {
		const imgs = await loadScene(plan, (d, n) => {
			if (token === sToken) setSceneStatus(`Loading avatar images ${d} of ${n}…`);
		});
		if (token !== sToken) return;
		sBuilt = { plan, imgs, box: null };
		// The images loaded, so every Habbo name exists: the wardrobe may save their looks.
		document.dispatchEvent(new Event("wardrobe:loaded"));
		sCur = Math.min(sCur, plan.length - 1);
		ui.scrub.max = plan.length - 1;
		resizeSceneCanvas();
	} catch (err) {
		if (token === sToken) setSceneStatus(err.message, true);
	}
}

function resizeSceneCanvas() {
	if (!sBuilt) return;
	sBuilt.box = sceneBox(sBuilt.plan, sBuilt.imgs, !!scene.floor);
	ui.canvas.width = sBuilt.box.width * scene.zoom;
	ui.canvas.height = sBuilt.box.height * scene.zoom;
	ui.stage.style.background = backgroundBase(scene.bg);
	const n = sBuilt.plan.length;
	setSceneStatus(`${scene.actors.length} avatars · ${n} frames · ${(n / scene.fps).toFixed(1)} s · GIF size ${ui.canvas.width} × ${ui.canvas.height} px`);
	drawSceneNow();
}

function drawSceneNow() {
	if (!sBuilt?.box) return;
	// Avatars hidden with the eye button are left out of the preview only.
	let { plan, imgs } = sBuilt;
	const show = plan.tracks.map((_, k) => !hiddenActors.has(scene.actors[k]));
	if (show.includes(false)) {
		plan = { ...plan, tracks: plan.tracks.filter((_, k) => show[k]) };
		imgs = imgs.filter((_, k) => show[k]);
	}
	drawScene(sctx, plan, imgs, sCur, sBuilt.box, sceneLook());
	drawHoverTile();
	ui.scrub.value = sCur;
	showActorProgress();
	if (tracksView) tracks.setFrame(sCur);
}

let sLast = 0;
function sceneTick(now) {
	requestAnimationFrame(sceneTick);
	if (!sPlaying || !sBuilt?.box) return;
	if (now - sLast < 1000 / scene.fps) return;
	sLast = now;
	sCur = (sCur + 1) % sBuilt.plan.length;
	drawSceneNow();
}
requestAnimationFrame(sceneTick);

function setScenePlaying(on) {
	sPlaying = on;
	ui.play.setAttribute("aria-pressed", String(on));
	ui.play.querySelector("span").textContent = on ? "Pause" : "Play";
}
ui.play.addEventListener("click", () => setScenePlaying(!sPlaying));
ui.scrub.addEventListener("input", () => {
	setScenePlaying(false);
	sCur = +ui.scrub.value;
	drawSceneNow();
});

/* ---------- GIF export ---------- */
ui.gif.addEventListener("click", async () => {
	ui.gif.disabled = true;
	const label = ui.gif.querySelector("span");
	const labelHtml = label.innerHTML;
	label.textContent = "Making GIF…";
	try {
		clearTimeout(sTimer);
		await rebuildScene();
		if (!sBuilt?.box) throw new Error(ui.status.textContent || "No frames to save.");
		await new Promise((r) => setTimeout(r, 30));
		const blob = renderSceneGif(sBuilt.plan, sBuilt.imgs, sceneLook());
		const url = URL.createObjectURL(blob);
		const file = `habbo-scene-${scene.example || "custom"}-${Date.now()}.gif`;
		if (ui.resultImg.src.startsWith("blob:")) URL.revokeObjectURL(ui.resultImg.src);
		ui.resultImg.src = url;
		ui.resultLink.href = url;
		ui.resultLink.download = file;
		ui.resultInfo.textContent = `${file} · ${(blob.size / 1024).toFixed(1)} KB`;
		ui.result.hidden = false;
		ui.resultLink.click();
		ui.result.scrollIntoView({ behavior: "smooth", block: "nearest" });
	} catch (err) {
		setSceneStatus(err.message, true);
	} finally {
		ui.gif.disabled = false;
		label.innerHTML = labelHtml;
	}
});

/* ---------- Start ---------- */
/* ---------- Tile coordinates ----------
 * The Tiles button shows the x and y of the tile under the pointer (or under
 * a tap on a touch screen), so a start tile is easy to choose. The tile gets
 * a red outline in the preview only; the GIF does not show it.
 */
const TILES_KEY = "habbo-animator:scene:show-tiles";
const tilesBtn = q("#btn-tiles");
const tileTip = q("#tile-tip");
let showTiles = localStorage.getItem(TILES_KEY) === "1";
/** @type {[number, number] | null} */
let hoverTile = null;

/** The tile under a pointer event, or null. Tile centres are whole numbers. */
function tileAt(e) {
	if (!sBuilt?.box) return null;
	const r = ui.canvas.getBoundingClientRect();
	if (!r.width || !r.height) return null;
	const z = scene.zoom, s = sBuilt.plan.scale;
	// Canvas pixels may be scaled by CSS: go back to stage pixels, then to tiles.
	const sx = ((e.clientX - r.left) * ui.canvas.width) / r.width / z - sBuilt.box.ox;
	const sy = ((e.clientY - r.top) * ui.canvas.height) / r.height / z - sBuilt.box.oy;
	const a = sx / (32 * s), b = sy / (16 * s); // a = x - y, b = x + y (see tileToScreen)
	return [Math.round((a + b) / 2), Math.round((b - a) / 2)];
}

/** Red outline on the hovered tile (preview canvas only). */
function drawHoverTile() {
	if (!showTiles || !hoverTile || !sBuilt?.box) return;
	const z = scene.zoom, s = sBuilt.plan.scale, box = sBuilt.box;
	const [cx, cy] = tileToScreen(hoverTile[0], hoverTile[1], s);
	const X = (cx + box.ox) * z, Y = (cy + box.oy) * z, w = 32 * s * z, h = 16 * s * z;
	sctx.beginPath();
	sctx.moveTo(X, Y - h);
	sctx.lineTo(X + w, Y);
	sctx.lineTo(X, Y + h);
	sctx.lineTo(X - w, Y);
	sctx.closePath();
	sctx.fillStyle = "rgb(193 18 31 / 0.25)";
	sctx.fill();
	sctx.lineWidth = 2 * z;
	sctx.strokeStyle = "#c1121f";
	sctx.stroke();
}

/** Put the x, y label next to the pointer. */
function showTileTip(e) {
	const t = tileAt(e);
	if (!t) return hideTileTip();
	hoverTile = t;
	const starts = scene.actors.filter((a) => a.tile[0] === t[0] && a.tile[1] === t[1]).map((a) => a.name || "an avatar");
	tileTip.textContent = `x ${t[0]}, y ${t[1]}${starts.length ? ` · start of ${starts.join(", ")}` : ""}`;
	const sr = ui.stage.getBoundingClientRect();
	tileTip.hidden = false;
	// element.style is allowed by the page CSP; a style="" attribute is not.
	const left = Math.min(e.clientX - sr.left + ui.stage.scrollLeft + 14, ui.stage.scrollWidth - tileTip.offsetWidth - 4);
	tileTip.style.left = `${Math.max(4, left)}px`;
	tileTip.style.top = `${e.clientY - sr.top + ui.stage.scrollTop + 14}px`;
	drawSceneNow();
}

function hideTileTip() {
	hoverTile = null;
	tileTip.hidden = true;
	drawSceneNow();
}

function setShowTiles(on) {
	showTiles = on;
	tilesBtn.setAttribute("aria-pressed", String(on));
	ui.stage.classList.toggle("show-tiles", on);
	try { localStorage.setItem(TILES_KEY, on ? "1" : "0"); } catch { /* private mode: keep it for this page */ }
	if (!on) hideTileTip();
}

tilesBtn.addEventListener("click", () => setShowTiles(!showTiles));
ui.canvas.addEventListener("pointermove", (e) => { if (showTiles) showTileTip(e); });
ui.canvas.addEventListener("pointerdown", (e) => { if (showTiles) showTileTip(e); });
ui.canvas.addEventListener("pointerleave", (e) => { if (showTiles && e.pointerType !== "touch") hideTileTip(); });
setShowTiles(showTiles);

showSceneView();
writeSceneForm();
rebuildScene();
