/**
 * Shared clip editor: the clip form (pose, actions, hand item, sign, face,
 * direction, length) and the timeline of clip cards (select, drag to reorder,
 * add clip).
 *
 * The One avatar page uses it for its single timeline. The Group scene page
 * uses it for the timeline of one avatar in the scene. The editor changes the
 * model it is given ({ clips, selected }) and then calls onChange, so the page
 * can save and rebuild its preview.
 *
 * Needs lib/hand-items.js, lib/clip-renderer.js and lib/clip-helpers.js first,
 * and lib/timeline-editor.js before the first editor is made.
 */

/** Saved choice between the clip cards and the timeline editor, for both pages. */
const CLIP_VIEW_KEY = "habbo-animator:timeline-view";

/** Screen layout of the 8 body directions. null is the centre cell. */
const COMPASS = [
	[6, 7, 0],
	[5, null, 1],
	[4, 3, 2],
];
const DIR_NAMES = ["up right", "right", "down right", "down", "down left", "left", "up left", "up"];
const POSE_NAMES = { stand: "Stand", walk: "Walk", sit: "Sit", lay: "Lay" };
const GESTURE_NAMES = { sml: "smile", sad: "sad", agr: "angry", srp: "surprised", spk: "talk", eyb: "eyes closed" };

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

/** @param {PageClip} c @returns {Clip} */
function toEngineClip(c) {
	const turn = c.pose === "lay" ? 0 : c.headTurn;
	return { ...c, head: (c.body + turn + 8) % 8 };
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

/** Text shown in the hand item box for an item ID. */
const handLabel = (id) => (HAND_ITEM_BY_ID.has(id) ? `${handItemName(id)} (#${id})` : `Hand item #${id}`);

/** Hand items sorted by name, drinkable ones marked. */
const HAND_SORTED = [...HAND_ITEMS]
	.map(([id, , use]) => ({ id, name: handItemName(id), drink: use !== null }))
	.sort((a, b) => a.name.localeCompare(b.name));

/** Hand items that match typed text ("rose", "#1000"). Names that start with it come first. */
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

/** Text under "Travel across the floor": what on and off do for the pose. */
const MOVE_HINTS = {
	walk: "On: walks to a new place, 1 tile per step. Off: walks on the same spot.",
	lay: "On: rolls across the floor. Off: lies still on the same spot.",
	still: "Stand and Sit always stay on the same spot.",
};

const ICON = {
	left: '<svg class="icon" viewBox="0 0 24 24"><path d="m15 18-6-6 6-6"/></svg>',
	right: '<svg class="icon" viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
	copy: '<svg class="icon" viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a1 1 0 0 1 1-1h9"/></svg>',
	trash: '<svg class="icon" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
	grip: '<svg class="icon" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg>',
	plus: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
};

/**
 * Markup of the clip form. Every id starts with the prefix p, so two editors
 * can live on one page.
 * @param {string} p Id prefix.
 */
function clipFormHtml(p) {
	return `
	<div class="clip-head">
		<h2 data-r="title">Clip 1</h2>
		<div class="icon-row">
			<button type="button" class="btn btn-icon" data-r="left" aria-label="Move clip earlier" data-tip="Move this clip one place earlier">${ICON.left}</button>
			<button type="button" class="btn btn-icon" data-r="right" aria-label="Move clip later" data-tip="Move this clip one place later">${ICON.right}</button>
			<button type="button" class="btn btn-icon" data-r="copy" aria-label="Duplicate clip" data-tip="Make a copy of this clip">${ICON.copy}</button>
			<button type="button" class="btn btn-icon btn-danger" data-r="delete" aria-label="Delete clip" data-tip="Delete this clip">${ICON.trash}</button>
		</div>
	</div>

	<fieldset class="chips">
		<legend>Pose</legend>
		<label class="chip" data-tip="Stand still"><input type="radio" name="${p}-pose" value="stand"><svg class="icon" viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><path d="M12 7v7m0 0-3 7m3-7 3 7M8 11h8"/></svg>Stand</label>
		<label class="chip" data-tip="Walk. Turn on Travel across the floor to change place"><input type="radio" name="${p}-pose" value="walk"><svg class="icon" viewBox="0 0 24 24"><circle cx="13" cy="4" r="2"/><path d="m9 21 3-7 3 3v4M7 11l4-4 4 3 3 1"/></svg>Walk</label>
		<label class="chip" data-tip="Sit on the floor"><input type="radio" name="${p}-pose" value="sit"><svg class="icon" viewBox="0 0 24 24"><circle cx="9" cy="5" r="2"/><path d="M9 7v7h7v6M5 20v-6"/></svg>Sit</label>
		<label class="chip" data-tip="Lie on the floor. Turn on Travel across the floor to roll"><input type="radio" name="${p}-pose" value="lay"><svg class="icon" viewBox="0 0 24 24"><circle cx="5" cy="13" r="2"/><path d="M8 14h13M3 18h18"/></svg>Lay</label>
	</fieldset>

	<div class="move-row" data-r="moveRow">
		<label class="switch" data-tip="On: the avatar changes place on the floor. Off: it stays on the same spot"><input type="checkbox" data-r="move" aria-describedby="${p}-move-hint"> Travel across the floor</label>
		<div class="field field-inline">
			<label for="${p}-tile-frames">Speed</label>
			<select id="${p}-tile-frames" data-r="tileFrames" data-tip="How fast the avatar travels. Normal crosses 1 tile in 4 frames">
				<option value="2">Fast</option>
				<option value="4">Normal</option>
				<option value="6">Slow</option>
				<option value="8">Very slow</option>
			</select>
		</div>
		<p class="hint move-hint" id="${p}-move-hint" data-r="moveHint"></p>
	</div>

	<fieldset class="chips">
		<legend>Add actions <span class="hint">(mix any of them)</span></legend>
		<label class="chip" data-tip="Wave a hand"><input type="checkbox" data-r="wave"><svg class="icon" viewBox="0 0 24 24"><path d="M7 11V5a2 2 0 0 1 4 0v5m0-1V4a2 2 0 0 1 4 0v6m0-3a2 2 0 0 1 4 0v7a7 7 0 0 1-14 0v-2"/></svg>Wave</label>
		<label class="chip" data-tip="Hold the hand item"><input type="checkbox" name="${p}-hand" value="carry"><svg class="icon" viewBox="0 0 24 24"><path d="M6 8h12l-2 13H8zM9 8V4h6v4"/></svg>Carry</label>
		<label class="chip" data-tip="Drink or use the hand item"><input type="checkbox" name="${p}-hand" value="drink"><svg class="icon" viewBox="0 0 24 24"><path d="M7 4h10l-1 16H8zM7 9h10"/></svg>Drink</label>
		<label class="chip" data-tip="Hold up a sign"><input type="checkbox" data-r="signOn"><svg class="icon" viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="10" rx="1"/><path d="M12 13v8"/></svg>Sign</label>
	</fieldset>
	<p class="hint" data-r="layNote" hidden>The imager does not draw wave, hand items or signs when the avatar lays.</p>

	<div class="field-row">
		<div class="field hand-item-field" data-r="handField">
			<label for="${p}-hand-item">Hand item <span class="hint">(type a name or #ID)</span></label>
			<div class="combo">
				<input id="${p}-hand-item" data-r="handItem" type="text" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${p}-hand-list" autocomplete="off" spellcheck="false" placeholder="for example: coffee, rose, #1000">
				<ul id="${p}-hand-list" data-r="handList" class="combo-list" role="listbox" aria-label="Hand items" hidden></ul>
			</div>
		</div>
		<div class="field" data-r="signField">
			<label for="${p}-sign">Sign</label>
			<select id="${p}-sign" data-r="sign"></select>
		</div>
	</div>

	<div class="field">
		<label for="${p}-gesture">Face</label>
		<select id="${p}-gesture" data-r="gesture">
			<option value="none">Normal</option>
			<option value="sml">Smile</option>
			<option value="sad">Sad</option>
			<option value="agr">Angry</option>
			<option value="srp">Surprised</option>
			<option value="spk">Talk</option>
			<option value="eyb">Eyes closed</option>
		</select>
	</div>

	<div class="dir-row">
		<fieldset class="compass" data-r="compass">
			<legend>Body direction</legend>
		</fieldset>
		<div class="field">
			<label for="${p}-head">Head direction</label>
			<select id="${p}-head" data-r="head" data-tip="Turn the head one step to the left or right of the body">
				<option value="same">Same as body</option>
				<option value="-1">Turn left</option>
				<option value="1">Turn right</option>
			</select>
		</div>
	</div>

	<div class="field">
		<label for="${p}-frames">Length <span class="hint" data-r="framesSeconds"></span></label>
		<input id="${p}-frames" data-r="frames" type="number" min="1" max="240" inputmode="numeric">
	</div>`;
}

/** Clamp a number input to an integer range. */
const intIn = (v, min, max, fallback) => {
	const n = Math.round(Number(v));
	return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

class ClipEditor {
	/**
	 * @param {object} o
	 * @param {HTMLElement} o.form Element that gets the clip form.
	 * @param {HTMLElement} o.timeline Element that gets the clip cards (a .timeline).
	 * @param {string} o.prefix Id prefix, unique on the page.
	 * @param {() => number} o.getFps Frames per second, for the length in seconds.
	 * @param {(rebuild: boolean) => void} o.onChange Called after an edit. rebuild is
	 *   true when the frames changed, false when only the selected clip changed.
	 * @param {(frame: number) => void} [o.onSeek] Show a frame in the preview and pause.
	 *   Called when the ruler of the timeline editor is clicked.
	 */
	constructor({ form, timeline, prefix, getFps, onChange, onSeek = () => {} }) {
		this.form = form;
		this.timeline = timeline;
		this.prefix = prefix;
		this.getFps = getFps;
		this.onChange = onChange;
		/** @type {{ clips: PageClip[], selected: number }} */
		this.model = { clips: [newClip()], selected: 0 };
		this.drag = null;
		this.handMatches = [];
		this.handActive = -1;

		form.innerHTML = clipFormHtml(prefix);
		/** @type {Record<string, HTMLElement>} */
		this.r = {};
		for (const node of form.querySelectorAll("[data-r]")) this.r[node.dataset.r] = node;

		this.buildCompass();
		for (const [id, name] of Object.entries(SIGNS)) {
			this.r.sign.append(new Option(/^\d+$/.test(name) ? `Number ${name}` : name, id));
		}
		this.bindForm();
		this.bindHandSearch();

		// "Cards" shows the clip cards, "Editor" shows the timeline editor with lanes.
		this.editorView = localStorage.getItem(CLIP_VIEW_KEY) === "editor";
		this.lanes = new LaneEditor({ editor: this, getFps, onSeek });
		this.viewSwitch = tlViewSwitch(["Cards", "Editor"], (on) => {
			this.editorView = on;
			localStorage.setItem(CLIP_VIEW_KEY, on ? "editor" : "cards");
			this.renderTimeline();
		});
		timeline.before(this.viewSwitch.root);
		timeline.after(this.lanes.root);
	}

	/** Use a new model. The editor changes this object in place. */
	setModel(model) {
		this.model = model;
		this.model.selected = Math.min(Math.max(0, model.selected | 0), model.clips.length - 1);
		this.render();
	}

	get clip() {
		return this.model.clips[this.model.selected];
	}

	/** Call the page after an edit, then draw the form again. */
	changed(rebuild) {
		this.onChange(rebuild);
		this.render();
	}

	/* ---------- Form ---------- */

	buildCompass() {
		this.compassGrid = document.createElement("div");
		this.compassGrid.className = "compass-grid";
		for (const row of COMPASS) {
			for (const dir of row) {
				if (dir === null) {
					this.compassCenter = document.createElement("span");
					this.compassCenter.className = "center";
					this.compassGrid.append(this.compassCenter);
					continue;
				}
				const b = document.createElement("button");
				b.type = "button";
				b.dataset.dir = dir;
				b.setAttribute("aria-label", `Face ${DIR_NAMES[dir]} (direction ${dir})`);
				b.dataset.tip = `Face ${DIR_NAMES[dir]} (direction ${dir})`;
				// Arrow points right at 0 degrees. Direction 1 is right, each step is 45 degrees.
				b.innerHTML = `<svg class="icon" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>`;
				// Set with element.style, not a style="" attribute: the page CSP blocks inline style attributes.
				b.querySelector("svg").style.transform = `rotate(${(dir - 1) * 45}deg)`;
				this.compassGrid.append(b);
			}
		}
		this.r.compass.append(this.compassGrid);
	}

	bindForm() {
		const r = this.r;
		this.form.addEventListener("input", (e) => {
			// The hand item box changes the clip only when an item is picked.
			if (e.target === r.handItem) return;
			this.readForm(e.target);
			this.changed(true);
		});
		this.compassGrid.addEventListener("click", (e) => {
			const b = e.target.closest("button[data-dir]");
			if (!b) return;
			this.clip.body = +b.dataset.dir;
			this.changed(true);
		});
		r.left.addEventListener("click", () => this.moveBy(-1));
		r.right.addEventListener("click", () => this.moveBy(1));
		r.copy.addEventListener("click", () => {
			const m = this.model;
			m.clips.splice(m.selected + 1, 0, newClip(structuredClone(this.clip)));
			m.selected++;
			this.changed(true);
		});
		r.delete.addEventListener("click", () => {
			const m = this.model;
			if (m.clips.length === 1) return;
			m.clips.splice(m.selected, 1);
			m.selected = Math.min(m.selected, m.clips.length - 1);
			this.changed(true);
		});
	}

	readForm(target) {
		const r = this.r, c = this.clip, p = this.prefix;
		c.pose = this.form.querySelector(`input[name="${p}-pose"]:checked`).value;
		c.move = r.move.checked;
		c.tileFrames = +r.tileFrames.value;
		c.wave = r.wave.checked;
		if (target?.name === `${p}-hand`) {
			// Carry and drink use the same hand, so only one can be on.
			c.hand = target.checked ? target.value : "none";
		}
		c.sign = r.signOn.checked ? intIn(r.sign.value, 0, 17, 11) : -1;
		c.gesture = r.gesture.value;
		c.headTurn = r.head.value === "same" ? 0 : +r.head.value;
		c.frames = intIn(r.frames.value, 1, 240, c.frames);
	}

	/** Draw the form and the timeline from the model. */
	render() {
		const r = this.r, c = this.clip, m = this.model, p = this.prefix;
		r.title.textContent = `Clip ${m.selected + 1} of ${m.clips.length}`;
		this.form.querySelector(`input[name="${p}-pose"][value="${c.pose}"]`).checked = true;
		r.move.checked = c.move;
		r.tileFrames.value = String(c.tileFrames);
		// Walk and Lay can move. A moving Lay is a roll on the floor.
		const canMove = c.pose === "walk" || c.pose === "lay";
		r.move.disabled = !canMove;
		// Speed changes only how fast the avatar travels, so it needs the switch on.
		r.tileFrames.disabled = !canMove || !c.move;
		r.moveRow.setAttribute("aria-disabled", String(!canMove));
		r.moveHint.textContent = MOVE_HINTS[canMove ? c.pose : "still"];

		const lay = c.pose === "lay";
		r.layNote.hidden = !lay;
		r.wave.checked = c.wave;
		r.wave.disabled = lay;
		for (const box of this.form.querySelectorAll(`input[name="${p}-hand"]`)) {
			box.checked = c.hand === box.value;
			box.disabled = lay;
		}
		r.signOn.checked = c.sign >= 0;
		r.signOn.disabled = lay;
		// Do not overwrite the box while someone types in it.
		if (document.activeElement !== r.handItem) r.handItem.value = handLabel(c.handItem);
		r.handField.hidden = c.hand === "none" || lay;
		r.sign.value = c.sign < 0 ? 11 : c.sign;
		r.signField.hidden = c.sign < 0 || lay;

		r.gesture.value = c.gesture;
		r.head.value = c.headTurn === 0 ? "same" : String(c.headTurn);
		r.head.disabled = lay;
		r.frames.value = c.frames;
		r.framesSeconds.textContent = `(${c.frames} frames = ${(c.frames / this.getFps()).toFixed(2)} s)`;

		for (const b of this.compassGrid.querySelectorAll("button")) {
			b.setAttribute("aria-pressed", String(+b.dataset.dir === c.body));
		}
		this.compassCenter.textContent = c.body;

		r.left.disabled = m.selected === 0;
		r.right.disabled = m.selected === m.clips.length - 1;
		r.delete.disabled = m.clips.length === 1;

		this.renderTimeline();
	}

	/* ---------- Timeline ---------- */

	renderTimeline() {
		this.viewSwitch.set(this.editorView);
		this.timeline.hidden = this.editorView;
		this.lanes.root.hidden = !this.editorView;
		if (this.editorView) {
			this.timeline.innerHTML = "";
			this.lanes.render();
			return;
		}
		this.renderCards();
	}

	/** The clip cards: select, drag to reorder, add a clip. */
	renderCards() {
		const m = this.model;
		this.timeline.innerHTML = "";
		m.clips.forEach((c, i) => {
			// A card is a list item with a select button and a drag grip.
			const item = document.createElement("div");
			item.className = "clip-item";
			item.setAttribute("role", "listitem");
			item.dataset.index = i;
			const b = document.createElement("button");
			b.type = "button";
			b.className = "clip-card";
			b.dataset.tip = "Select this clip to edit it";
			b.setAttribute("aria-current", String(i === m.selected));
			b.innerHTML = `<b>Clip ${i + 1}</b><span></span><span class="hint">${c.frames} frames · faces ${DIR_NAMES[c.body]}${c.pose === "walk" && c.move ? " · moves" : ""}</span><i class="bar"></i>`;
			b.querySelector("span").textContent = clipSummary(c);
			b.addEventListener("click", () => {
				m.selected = i;
				this.changed(false);
			});
			const grip = document.createElement("span");
			grip.className = "clip-grip";
			grip.dataset.tip = "Drag to move this clip";
			grip.setAttribute("aria-hidden", "true");
			grip.innerHTML = ICON.grip;
			grip.addEventListener("pointerdown", (e) => this.startDrag(e, item, i));
			item.append(b, grip);
			this.timeline.append(item);
		});
		const add = document.createElement("button");
		add.type = "button";
		add.className = "clip-card add";
		add.dataset.tip = "Add a new clip at the end. It starts as a copy of the last clip";
		add.innerHTML = `${ICON.plus}Add clip`;
		add.addEventListener("click", () => {
			// A new clip starts from the last clip, so the action continues.
			const last = m.clips[m.clips.length - 1];
			m.clips.push(newClip({ ...structuredClone(last) }));
			m.selected = m.clips.length - 1;
			this.changed(true);
			this.timeline.querySelector(".clip-card.add")?.previousElementSibling
				?.scrollIntoView({ block: "nearest", inline: "nearest" });
		});
		this.timeline.append(add);
	}

	/**
	 * Show play progress on the card of the clip that plays now.
	 * @param {number} clipIndex Clip that plays, or -1 for none.
	 * @param {number} part Share of that clip played, 0 to 1.
	 */
	showProgress(clipIndex, part) {
		if (this.editorView) {
			if (clipIndex < 0) return;
			const start = this.model.clips.slice(0, clipIndex).reduce((n, c) => n + c.frames, 0);
			const len = this.model.clips[clipIndex]?.frames ?? 1;
			return this.lanes.setFrame(start + Math.max(0, Math.round(part * len) - 1));
		}
		this.timeline.querySelectorAll(".clip-card:not(.add)").forEach((card, i) => {
			const bar = card.querySelector(".bar");
			if (bar) bar.style.width = i === clipIndex ? `${part * 100}%` : "0";
		});
	}

	moveBy(step) {
		const m = this.model, i = m.selected, j = i + step;
		if (j < 0 || j >= m.clips.length) return;
		[m.clips[i], m.clips[j]] = [m.clips[j], m.clips[i]];
		m.selected = j;
		this.changed(true);
	}

	/** Move a clip from one place to another. The selected clip stays selected. */
	moveTo(from, to) {
		const m = this.model;
		const selected = m.clips[m.selected];
		const [c] = m.clips.splice(from, 1);
		m.clips.splice(to, 0, c);
		m.selected = m.clips.indexOf(selected);
		this.changed(true);
	}

	/* ---------- Drag to reorder ----------
	 * Drag a card by its grip. A line shows where the clip will go. Near the
	 * edges of the timeline, the timeline scrolls. The arrow buttons in the
	 * clip form do the same with a keyboard.
	 */

	/** Index the dragged clip goes to, from the pointer x position. */
	dropIndex(x) {
		let to = 0;
		for (const it of this.timeline.querySelectorAll(".clip-item:not(.dragging)")) {
			const r = it.getBoundingClientRect();
			if (x > r.left + r.width / 2) to++;
		}
		return to;
	}

	startDrag(e, item, from) {
		if (e.button !== 0 || this.model.clips.length < 2) return;
		e.preventDefault();
		e.target.setPointerCapture?.(e.pointerId);
		const tl = this.timeline;
		const d = (this.drag = { from, to: from, startX: e.clientX, x: e.clientX, raf: 0 });
		item.classList.add("dragging");
		tl.classList.add("is-dragging");
		const move = (ev) => {
			d.x = ev.clientX;
			item.style.transform = `translateX(${ev.clientX - d.startX}px)`;
			d.to = this.dropIndex(ev.clientX);
			tl.querySelectorAll(".clip-item").forEach((it) => it.classList.remove("drop-before", "drop-after"));
			const rest = [...tl.querySelectorAll(".clip-item:not(.dragging)")];
			if (rest[d.to]) rest[d.to].classList.add("drop-before");
			else rest[rest.length - 1]?.classList.add("drop-after");
		};
		// Scroll the timeline while the pointer is near one of its edges.
		const autoScroll = () => {
			if (this.drag !== d) return;
			const tr = tl.getBoundingClientRect();
			if (d.x < tr.left + 40) tl.scrollLeft -= 8;
			else if (d.x > tr.right - 40) tl.scrollLeft += 8;
			d.raf = requestAnimationFrame(autoScroll);
		};
		d.raf = requestAnimationFrame(autoScroll);
		const end = () => {
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", end);
			window.removeEventListener("pointercancel", end);
			cancelAnimationFrame(d.raf);
			this.drag = null;
			tl.classList.remove("is-dragging");
			if (d.to !== d.from) this.moveTo(d.from, d.to);
			else this.renderTimeline();
		};
		window.addEventListener("pointermove", move);
		window.addEventListener("pointerup", end);
		window.addEventListener("pointercancel", end);
	}

	/* ---------- Hand item search box ----------
	 * A combobox: type part of a name or an ID ("rose", "#1000", "1000") and
	 * pick from the list with the mouse, or with the arrow keys and Enter.
	 * Escape or leaving the box keeps the item that was there before.
	 */

	bindHandSearch() {
		const input = this.r.handItem, list = this.r.handList;
		const keep = () => {
			input.value = handLabel(this.clip.handItem);
			this.handClose();
		};
		input.addEventListener("focus", () => {
			input.select();
			this.handOpen("");
		});
		input.addEventListener("input", () => this.handOpen(input.value));
		input.addEventListener("keydown", (e) => {
			if (e.key === "ArrowDown" || e.key === "ArrowUp") {
				e.preventDefault();
				if (list.hidden) return this.handOpen(input.value);
				const n = this.handMatches.length;
				if (!n) return;
				this.handActive = (this.handActive + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
				this.handMark();
			} else if (e.key === "Enter") {
				e.preventDefault();
				if (!list.hidden && this.handActive >= 0) this.handPick(this.handActive);
			} else if (e.key === "Escape") {
				keep();
			}
		});
		// Leaving without a pick keeps the item that was there before.
		input.addEventListener("blur", keep);
		// A press anywhere outside the box closes the list. Some presses (for
		// example on a clip grip) do not move the focus, so blur alone is not enough.
		document.addEventListener("pointerdown", (e) => {
			if (list.hidden || e.target.closest(".combo") === input.parentElement) return;
			keep();
		});
		// pointerdown (not click) so the pick happens before the input loses focus.
		list.addEventListener("pointerdown", (e) => {
			const li = e.target.closest("[role=option]");
			if (!li) return;
			e.preventDefault();
			this.handPick(+li.dataset.index);
		});
	}

	handOpen(text) {
		const input = this.r.handItem, list = this.r.handList;
		this.handMatches = handFilter(text);
		this.handActive = this.handMatches.length ? 0 : -1;
		list.innerHTML = "";
		if (!this.handMatches.length) {
			const li = document.createElement("li");
			li.className = "combo-empty";
			li.textContent = "No hand item matches.";
			list.append(li);
		}
		this.handMatches.forEach((it, i) => {
			const li = document.createElement("li");
			li.id = `${this.prefix}-hand-opt-${it.id}`;
			li.setAttribute("role", "option");
			li.dataset.index = i;
			const name = document.createElement("span");
			name.textContent = it.name;
			const meta = document.createElement("span");
			meta.className = "combo-meta";
			meta.textContent = `#${it.id}${it.drink ? " · drink" : ""}`;
			li.append(name, meta);
			list.append(li);
		});
		list.hidden = false;
		input.setAttribute("aria-expanded", "true");
		this.handMark();
	}

	handClose() {
		this.r.handList.hidden = true;
		this.r.handItem.setAttribute("aria-expanded", "false");
		this.r.handItem.removeAttribute("aria-activedescendant");
	}

	/** Mark the active option and keep it in view. */
	handMark() {
		this.r.handList.querySelectorAll("[role=option]").forEach((li) => {
			const on = +li.dataset.index === this.handActive;
			li.setAttribute("aria-selected", String(on));
			if (on) {
				this.r.handItem.setAttribute("aria-activedescendant", li.id);
				li.scrollIntoView({ block: "nearest" });
			}
		});
	}

	handPick(i) {
		const it = this.handMatches[i];
		if (!it) return;
		this.clip.handItem = it.id;
		this.r.handItem.value = handLabel(it.id);
		this.handClose();
		this.changed(true);
	}
}
