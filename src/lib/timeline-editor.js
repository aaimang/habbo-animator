/**
 * Timeline editors: clips as blocks on a frame ruler, as in a video editor.
 *
 * - LaneEditor: one clip track for one avatar, with lanes under it that show
 *   when the move, face, hand and sign change. ClipEditor shows it when the
 *   "Editor" view is on (One avatar page, and the actions of one scene avatar).
 * - TrackEditor: one track for each avatar of a group scene on one ruler,
 *   with an overview strip of the whole scene, an eye button that hides an
 *   avatar in the preview, and a quick-edit bar for the selected clip.
 *
 * A block is as wide as its clip is long. Click a block to select it. Drag
 * the selected block to move it in its track. Drag its right edge to change
 * its length. Click or drag on the ruler to move the playhead.
 *
 * Needs lib/clip-helpers.js and lib/clip-editor.js first (newClip, cleanClip,
 * clipSummary, POSE_NAMES, GESTURE_NAMES, DIR_NAMES, SIGNS, handItemName).
 * Limits: on touch screens, a swipe scrolls the timeline, so only the
 * selected block can be dragged. Text goes in with textContent only.
 */

/** Pixels per frame for each zoom step. */
const TL_ZOOMS = [4, 6, 8, 11, 15];
const TL_ZOOM_KEY = "habbo-animator:timeline-zoom";
/** Width of the sticky row titles at the left, in pixels. Same as --tl-head in style.css. */
const TL_HEAD = { narrow: 64, wide: 160 };
/** A pointer must move this far (px) before a press on a block becomes a drag. */
const TL_DRAG_PX = 6;

let tlZoom = (() => {
	const saved = localStorage.getItem(TL_ZOOM_KEY);
	const z = saved === null ? NaN : Number(saved);
	return Number.isInteger(z) && z >= 0 && z < TL_ZOOMS.length ? z : 2;
})();
const tlFw = () => TL_ZOOMS[tlZoom];

/** Keep pointer events on an element. Capture can fail (pointer already gone); then the drag still works. */
function tlCapture(el, id) {
	try {
		el.setPointerCapture(id);
	} catch {
		// Not needed for the drag to work.
	}
}

/** Change the zoom for all timeline editors on the page. */
function tlSetZoom(step) {
	tlZoom = Math.max(0, Math.min(TL_ZOOMS.length - 1, tlZoom + step));
	localStorage.setItem(TL_ZOOM_KEY, String(tlZoom));
}

const TL_ICON = {
	split: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M8 7l-4 5 4 5M16 7l4 5-4 5"/></svg>',
	out: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M20 20l-4-4"/></svg>',
	in: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M20 20l-4-4"/></svg>',
	lanes: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18"/></svg>',
	trash: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
	edit: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/></svg>',
	minus: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
	plus: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
	cards: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="7" height="14" rx="2"/><rect x="14" y="5" width="7" height="14" rx="2"/></svg>',
	eye: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
	eyeOff: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6C3.9 8.3 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.3-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
	tracks: '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h18M3 12h18M3 17h18"/><rect x="6" y="5" width="6" height="4" rx="1"/><rect x="11" y="15" width="7" height="4" rx="1"/></svg>',
};

/**
 * Make an element.
 * @param {string} tag
 * @param {string} [cls] Class names.
 * @param {string} [text] Text content (never HTML).
 */
function tlEl(tag, cls, text) {
	const e = document.createElement(tag);
	if (cls) e.className = cls;
	if (text != null) e.textContent = text;
	return e;
}

/** A button with a fixed icon (trusted markup from TL_ICON) and a text label. */
function tlButton(icon, label, tip, iconOnly = false) {
	const b = tlEl("button", "btn tl-btn");
	b.type = "button";
	b.innerHTML = TL_ICON[icon];
	const s = tlEl("span", iconOnly ? "visually-hidden" : "tl-btn-text", label);
	b.append(s);
	if (tip) b.dataset.tip = tip;
	if (iconOnly) b.setAttribute("aria-label", label);
	return b;
}

/**
 * The "Cards / Editor" switch.
 * @param {string[]} labels Two labels: cards view, editor view.
 * @param {(editor: boolean) => void} onPick
 */
function tlViewSwitch(labels, onPick) {
	const wrap = tlEl("div", "tl-switch");
	wrap.setAttribute("role", "group");
	wrap.setAttribute("aria-label", "View");
	const make = (i) => {
		const b = tlEl("button");
		b.type = "button";
		b.innerHTML = i ? TL_ICON.tracks : TL_ICON.cards;
		b.append(tlEl("span", "", labels[i]));
		b.addEventListener("click", () => onPick(i === 1));
		return b;
	};
	const cards = make(0), editor = make(1);
	wrap.append(cards, editor);
	return {
		root: wrap,
		/** Show which view is on. */
		set(isEditor) {
			cards.setAttribute("aria-pressed", String(!isEditor));
			editor.setAttribute("aria-pressed", String(isEditor));
		},
	};
}

/**
 * The frame ruler. Lines every 4 frames, a number every 8 frames, or every
 * 16 or 24 frames when the zoom is small, so the numbers do not overlap.
 * @param {number} frames Ruler length in frames.
 * @param {number} fps For the seconds under each number.
 * @param {(frame: number) => void} onSeek Called while the pointer presses or drags on the ruler.
 */
function tlRuler(frames, fps, onSeek) {
	const fw = tlFw();
	const r = tlEl("div", "tl-lane tl-ruler");
	r.style.width = `${frames * fw}px`;
	r.style.backgroundSize = `${fw * 4}px 100%`;
	// A number needs about 48 px of room.
	const step = 8 * Math.ceil(48 / (8 * fw));
	for (let f = 0; f <= frames; f += step) {
		const t = tlEl("span", "tl-tick", String(f));
		t.append(tlEl("small", "", `${(f / fps).toFixed(1)} s`));
		t.style.left = `${f * fw}px`;
		r.append(t);
	}
	r.dataset.tip = "Click or drag to see a frame";
	const at = (e) => Math.max(0, Math.min(frames - 1, Math.floor((e.clientX - r.getBoundingClientRect().left) / fw)));
	r.addEventListener("pointerdown", (e) => {
		if (e.button !== 0) return;
		e.preventDefault();
		tlCapture(r, e.pointerId);
		onSeek(at(e));
		const move = (ev) => onSeek(at(ev));
		const end = () => {
			r.removeEventListener("pointermove", move);
			r.removeEventListener("pointerup", end);
			r.removeEventListener("pointercancel", end);
		};
		r.addEventListener("pointermove", move);
		r.addEventListener("pointerup", end);
		r.addEventListener("pointercancel", end);
	});
	return r;
}

/** Short block label: the pose, or "Roll" for a moving Lay. */
const tlPoseLabel = (c) => (c.pose === "lay" && c.move ? "Roll" : POSE_NAMES[c.pose]);

/**
 * One clip block.
 * @param {PageClip} c
 * @param {number} i Clip number (0 based).
 * @param {boolean} selected
 * @param {string} name Accessible name start, for example "Clip 3" or "Groom, clip 3".
 */
function tlBlock(c, i, selected, name) {
	const fw = tlFw();
	const b = tlEl("button", `tl-block pose-${c.pose}`);
	b.type = "button";
	b.dataset.index = i;
	b.style.width = `${c.frames * fw}px`;
	b.setAttribute("aria-pressed", String(selected));
	b.setAttribute("aria-label", `${name}: ${clipSummary(c)}, ${c.frames} frames`);
	b.dataset.tip = clipSummary(c);
	b.append(tlEl("b", "", tlPoseLabel(c)), tlEl("small", "", `${c.frames} f`));
	if (selected) {
		const grip = tlEl("span", "tl-trim");
		grip.dataset.tip = "Drag to change the length";
		grip.setAttribute("aria-hidden", "true");
		b.append(grip);
	}
	return b;
}

/**
 * Drag on the blocks of one track: trim the selected block by its right
 * edge, or move a block to a new place in the track.
 * @param {HTMLElement} lane The track lane that holds the blocks.
 * @param {object} o
 * @param {() => PageClip[]} o.clips
 * @param {(i: number) => boolean} o.canDrag Only the selected block can be dragged on touch screens.
 * @param {(i: number, frames: number) => void} o.onTrimLive Length while the pointer moves.
 * @param {(i: number, frames: number) => void} o.onTrim Length when the pointer lets go.
 * @param {(from: number, to: number) => void} o.onMove
 */
function tlBindBlocks(lane, o) {
	let justDragged = false;
	// A click that ends a drag must not select a block too.
	lane.addEventListener("click", (e) => {
		if (justDragged) {
			e.stopPropagation();
			e.preventDefault();
			justDragged = false;
		}
	}, true);
	lane.addEventListener("pointerdown", (e) => {
		const block = e.target.closest(".tl-block");
		if (!block || e.button !== 0) return;
		const i = +block.dataset.index;
		const trim = !!e.target.closest(".tl-trim");
		if (!trim && !(e.pointerType === "mouse" || o.canDrag(i))) return;
		const fw = tlFw(), startX = e.clientX, start = o.clips()[i].frames;
		let mode = trim ? "trim" : "", frames = start, to = i;
		if (trim) {
			e.preventDefault();
			tlCapture(block, e.pointerId);
		}
		const blocks = () => [...lane.querySelectorAll(".tl-block")];
		const move = (ev) => {
			const dx = ev.clientX - startX;
			if (!mode && Math.abs(dx) > TL_DRAG_PX) {
				mode = "move";
				tlCapture(block, ev.pointerId);
				block.classList.add("dragging");
			}
			if (mode === "trim") {
				const n = Math.max(1, Math.min(240, start + Math.round(dx / fw)));
				if (n !== frames) o.onTrimLive(i, (frames = n));
			} else if (mode === "move") {
				block.style.transform = `translateX(${dx}px)`;
				// The block goes before the first other block whose middle is right of the pointer.
				to = 0;
				for (const b of blocks()) {
					if (b === block) continue;
					const r = b.getBoundingClientRect();
					if (ev.clientX > r.left + r.width / 2) to++;
				}
				for (const b of blocks()) b.classList.remove("drop-before", "drop-after");
				const rest = blocks().filter((b) => b !== block);
				if (rest[to]) rest[to].classList.add("drop-before");
				else rest[rest.length - 1]?.classList.add("drop-after");
			}
		};
		const end = () => {
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", end);
			window.removeEventListener("pointercancel", end);
			if (mode) {
				// The click that follows a drag is ignored. A re-render can drop that
				// click, so the flag also clears itself.
				justDragged = true;
				setTimeout(() => { justDragged = false; }, 0);
			}
			if (mode === "trim") o.onTrim(i, frames);
			else if (mode === "move") {
				block.style.transform = "";
				block.classList.remove("dragging");
				if (to !== i) o.onMove(i, to);
				else o.onMove(i, i);
			}
		};
		window.addEventListener("pointermove", move);
		window.addEventListener("pointerup", end);
		window.addEventListener("pointercancel", end);
	});
}

/** The red playhead line. */
function tlPlayhead() {
	const p = tlEl("div", "tl-playhead");
	p.setAttribute("aria-hidden", "true");
	return p;
}

/** Width of the sticky row titles for the current screen width. */
const tlHead = () => (matchMedia("(min-width: 700px)").matches ? TL_HEAD.wide : TL_HEAD.narrow);

/** Clip index and frame inside it for a frame of a clip list, or null past the end. */
function tlClipAt(clips, frame) {
	let f = frame;
	for (let k = 0; k < clips.length; k++) {
		if (f < clips[k].frames) return { k, offset: f };
		f -= clips[k].frames;
	}
	return null;
}

/**
 * Cut a clip in two at a frame of the clip list. Both parts keep all settings.
 * @returns {number} Index of the second part, or -1 if the frame is on a clip edge or past the end.
 */
function tlSplit(clips, frame) {
	const at = tlClipAt(clips, frame);
	if (!at || at.offset === 0) return -1;
	const c = clips[at.k];
	const rest = newClip(structuredClone(c));
	rest.frames = c.frames - at.offset;
	c.frames = at.offset;
	clips.splice(at.k + 1, 0, rest);
	return at.k + 1;
}

/** Move one item of a list. */
function tlMoveItem(list, from, to) {
	const [x] = list.splice(from, 1);
	list.splice(to, 0, x);
}

/* ------------------------------------------------------------------ */
/* E: one track with lanes                                            */
/* ------------------------------------------------------------------ */

/** What each lane says for a clip. "" means nothing happens in that lane. */
const TL_LANES = [
	{
		name: "Move",
		text: (c) => ((c.pose === "walk" || c.pose === "lay") && c.move ? `${c.pose === "lay" ? "Rolls" : "Moves"} ${DIR_NAMES[c.body]}` : ""),
	},
	{ name: "Face", text: (c) => GESTURE_NAMES[c.gesture] ?? "" },
	{
		name: "Hand",
		text: (c) => {
			if (c.pose === "lay") return "";
			const parts = [];
			if (c.wave) parts.push("wave");
			if (c.hand !== "none") parts.push(`${c.hand} ${handItemName(c.handItem).toLowerCase()}`);
			return parts.join(" + ");
		},
	},
	{ name: "Sign", text: (c) => (c.sign >= 0 && c.pose !== "lay" ? `Sign ${SIGNS[c.sign] ?? c.sign}` : "") },
];

/** Join clips that say the same thing in a lane into one part. */
function tlLaneParts(clips, text) {
	const parts = [];
	let start = 0;
	for (const c of clips) {
		const t = text(c);
		const last = parts[parts.length - 1];
		if (last && last.text === t) last.frames += c.frames;
		else parts.push({ start, frames: c.frames, text: t });
		start += c.frames;
	}
	return parts;
}

class LaneEditor {
	/**
	 * @param {object} o
	 * @param {ClipEditor} o.editor The clip editor that owns the model.
	 * @param {() => number} o.getFps
	 * @param {(frame: number) => void} o.onSeek Show this frame in the preview and pause.
	 */
	constructor({ editor, getFps, onSeek }) {
		this.editor = editor;
		this.getFps = getFps;
		this.onSeek = onSeek;
		this.frame = 0;
		this.showLanes = localStorage.getItem("habbo-animator:timeline-lanes") !== "0";
		this.root = tlEl("div", "tl-editor");
		this.root.hidden = true;

		const tools = tlEl("div", "tl-tools");
		tools.setAttribute("role", "toolbar");
		tools.setAttribute("aria-label", "Timeline tools");
		this.readout = tlEl("span", "tl-readout");
		this.readout.setAttribute("aria-live", "off");
		this.splitBtn = tlButton("split", "Split", "Cut the clip in two at the red playhead");
		this.zoomOut = tlButton("out", "Zoom out", "Make the timeline narrower", true);
		this.zoomIn = tlButton("in", "Zoom in", "Make the timeline wider", true);
		this.lanesBtn = tlButton("lanes", "Lanes", "Show or hide the lanes for move, face, hand and sign");
		tools.append(this.readout, this.splitBtn, tlEl("span", "tl-grow"), this.lanesBtn, this.zoomOut, this.zoomIn);

		this.scroll = tlEl("div", "tl-scroll");
		this.scroll.tabIndex = 0;
		this.scroll.setAttribute("aria-label", "Timeline. Scroll sideways to see all clips.");
		const hint = tlEl("p", "hint tl-hint", "Click a block to edit its clip. Drag the selected block to move it, and drag its red edge to change its length. The lanes show what each clip does.");
		this.root.append(tools, this.scroll, hint);

		this.splitBtn.addEventListener("click", () => {
			const m = this.editor.model;
			const k = tlSplit(m.clips, this.frame);
			if (k < 0) return;
			m.selected = k;
			this.editor.changed(true);
		});
		this.zoomOut.addEventListener("click", () => { tlSetZoom(-1); this.render(); });
		this.zoomIn.addEventListener("click", () => { tlSetZoom(1); this.render(); });
		this.lanesBtn.addEventListener("click", () => {
			this.showLanes = !this.showLanes;
			localStorage.setItem("habbo-animator:timeline-lanes", this.showLanes ? "1" : "0");
			this.render();
		});
	}

	get total() {
		return this.editor.model.clips.reduce((n, c) => n + c.frames, 0);
	}

	/** Build the ruler, the clip track and the lanes from the model. */
	render() {
		const m = this.editor.model, fps = this.getFps(), fw = tlFw();
		const total = this.total;
		const keepScroll = this.scroll.scrollLeft;
		this.scroll.innerHTML = "";
		const inner = tlEl("div", "tl-inner");
		const row = (title, lane, cls = "") => {
			const r = tlEl("div", `tl-row ${cls}`);
			r.append(tlEl("div", "tl-title", title), lane);
			inner.append(r);
			return r;
		};
		row("Frame", tlRuler(total, fps, (f) => this.seek(f)), "tl-row-ruler");

		const lane = tlEl("div", "tl-lane tl-clips");
		lane.style.width = `${total * fw}px`;
		m.clips.forEach((c, i) => {
			const b = tlBlock(c, i, i === m.selected, `Clip ${i + 1}`);
			b.addEventListener("click", () => {
				m.selected = i;
				this.editor.changed(false);
			});
			lane.append(b);
		});
		tlBindBlocks(lane, {
			clips: () => m.clips,
			canDrag: (i) => i === m.selected,
			onTrimLive: (i, n) => {
				m.clips[i].frames = n;
				this.render();
			},
			onTrim: () => this.editor.changed(true),
			onMove: (from, to) => {
				if (from === to) return this.render();
				this.editor.moveTo(from, to);
			},
		});
		row("Clips", lane, "tl-row-clips");

		if (this.showLanes) {
			for (const l of TL_LANES) {
				const ln = tlEl("div", "tl-lane tl-info");
				ln.style.width = `${total * fw}px`;
				for (const p of tlLaneParts(m.clips, l.text)) {
					const s = tlEl("span", p.text ? "tl-part" : "tl-part empty", p.text);
					s.style.left = `${p.start * fw}px`;
					s.style.width = `${p.frames * fw}px`;
					if (p.text) s.dataset.tip = p.text;
					ln.append(s);
				}
				row(l.name, ln, "tl-row-info");
			}
		}
		this.playhead = tlPlayhead();
		inner.append(this.playhead);
		this.scroll.append(inner);
		this.scroll.scrollLeft = keepScroll;
		this.lanesBtn.setAttribute("aria-pressed", String(this.showLanes));
		this.zoomOut.disabled = tlZoom === 0;
		this.zoomIn.disabled = tlZoom === TL_ZOOMS.length - 1;
		this.setFrame(Math.min(this.frame, Math.max(0, total - 1)));
	}

	seek(f) {
		this.setFrame(f);
		this.onSeek(f);
	}

	/** Move the playhead to a frame. Cheap: called on every preview frame. */
	setFrame(f) {
		this.frame = f;
		const total = this.total, fps = this.getFps();
		if (this.playhead) this.playhead.style.left = `${tlHead() + f * tlFw()}px`;
		this.readout.textContent = `Frame ${f + 1} / ${total} · ${(f / fps).toFixed(2)} s`;
		const at = tlClipAt(this.editor.model.clips, f);
		this.splitBtn.disabled = !at || at.offset === 0;
	}
}

/* ------------------------------------------------------------------ */
/* F: one track for each avatar of a group scene                      */
/* ------------------------------------------------------------------ */

class TrackEditor {
	/**
	 * @param {object} o
	 * @param {HTMLElement} o.root Element that gets the editor.
	 * @param {() => { name: string, clips: PageClip[] }[]} o.getActors
	 * @param {() => number} o.getFps
	 * @param {(frame: number) => void} o.onSeek Show this frame in the preview and pause.
	 * @param {() => void} o.onChange Called after an edit that changes frames.
	 * @param {(actor: number, clip: number) => void} o.onOpen Open the full clip settings.
	 * @param {(actor: number) => boolean} o.isHidden True when the avatar is hidden in the preview.
	 * @param {(actor: number) => void} o.onToggleHide Hide or show the avatar in the preview.
	 */
	constructor({ root, getActors, getFps, onSeek, onChange, onOpen, isHidden, onToggleHide }) {
		Object.assign(this, { root, getActors, getFps, onSeek, onChange, onOpen, isHidden, onToggleHide });
		this.sel = { actor: 0, clip: 0 };
		this.frame = 0;

		const tools = tlEl("div", "tl-tools");
		tools.setAttribute("role", "toolbar");
		tools.setAttribute("aria-label", "Track tools");
		this.readout = tlEl("span", "tl-readout");
		this.splitBtn = tlButton("split", "Split", "Cut the selected clip in two at the red playhead");
		this.deleteBtn = tlButton("trash", "Delete", "Delete the selected clip");
		this.zoomOut = tlButton("out", "Zoom out", "Make the tracks narrower", true);
		this.zoomIn = tlButton("in", "Zoom in", "Make the tracks wider", true);
		tools.append(this.readout, this.splitBtn, this.deleteBtn, tlEl("span", "tl-grow"), this.zoomOut, this.zoomIn);

		this.scroll = tlEl("div", "tl-scroll");
		this.scroll.tabIndex = 0;
		this.scroll.setAttribute("aria-label", "Tracks. Scroll sideways to see all clips.");

		// Overview: the whole scene in one strip. The red box is the part the tracks show.
		// It only scrolls the tracks; the scroll box and the keyboard do the same, so it is aria-hidden.
		this.overview = tlEl("div", "tl-overview");
		this.overview.setAttribute("aria-hidden", "true");
		this.overview.dataset.tip = "The whole scene. Click or drag to see that part of the tracks";
		this.ovBars = tlEl("div", "tl-ov-bars");
		this.ovView = tlEl("div", "tl-ov-view");
		this.ovHead = tlEl("div", "tl-ov-head");
		// The track holds the bars and the boxes, so their % positions line up.
		this.ovTrack = tlEl("div", "tl-ov-track");
		this.ovTrack.append(this.ovBars, this.ovView, this.ovHead);
		this.overview.append(this.ovTrack);
		this.scroll.addEventListener("scroll", () => this.updateOverview(), { passive: true });
		addEventListener("resize", () => this.updateOverview());
		this.bindOverview();

		this.quick = tlEl("div", "tl-quick");
		this.quickTitle = tlEl("h3", "tl-quick-title");
		const field = (label, control) => {
			const f = tlEl("div", "field");
			const l = tlEl("label", "", label);
			control.id = `tl-q-${label.toLowerCase()}`;
			l.htmlFor = control.id;
			f.append(l, control);
			return f;
		};
		this.qFrames = tlEl("input");
		this.qFrames.inputMode = "numeric";
		const less = tlButton("minus", "One frame less", "One frame less", true);
		const more = tlButton("plus", "One frame more", "One frame more", true);
		// field() adds the label for the box; then the box moves into the stepper.
		const lenField = field("Length", this.qFrames);
		const stepper = tlEl("div", "tl-stepper");
		stepper.append(less, this.qFrames, more);
		lenField.append(stepper);
		this.qPose = tlEl("select");
		for (const [v, n] of Object.entries(POSE_NAMES)) this.qPose.append(new Option(n, v));
		this.qFace = tlEl("select");
		this.qFace.append(new Option("Normal", "none"));
		for (const [v, n] of Object.entries(GESTURE_NAMES)) this.qFace.append(new Option(n[0].toUpperCase() + n.slice(1), v));
		const grid = tlEl("div", "tl-quick-grid");
		grid.append(lenField, field("Pose", this.qPose), field("Face", this.qFace));
		this.openBtn = tlButton("edit", "All settings", "Open every setting of this clip: direction, hand item, sign and more");
		this.hideBtn = tlButton("eye", "Hide in preview", "Hide this avatar in the preview, to see the others better. The GIF still has it");
		const qActs = tlEl("div", "tl-quick-acts");
		qActs.append(this.openBtn, this.hideBtn);
		this.quick.append(this.quickTitle, grid, qActs);
		const hint = tlEl("p", "hint tl-hint", "Each row is one avatar. Click a clip to change it. Drag the selected clip to move it, and drag its red edge to change its length. A striped part means the avatar keeps its last pose until the scene ends.");
		root.append(tools, this.overview, this.scroll, this.quick, hint);

		const setFrames = (n) => {
			const c = this.clip;
			if (!c) return;
			c.frames = Math.max(1, Math.min(240, n));
			this.changed();
		};
		less.addEventListener("click", () => setFrames(this.clip.frames - 1));
		more.addEventListener("click", () => setFrames(this.clip.frames + 1));
		this.qFrames.addEventListener("change", () => {
			const n = Math.round(Number(this.qFrames.value));
			if (Number.isFinite(n)) setFrames(n);
			else this.renderQuick();
		});
		this.qPose.addEventListener("change", () => {
			this.clip.pose = this.qPose.value;
			cleanClip(this.clip);
			this.changed();
		});
		this.qFace.addEventListener("change", () => {
			this.clip.gesture = this.qFace.value;
			this.changed();
		});
		this.openBtn.addEventListener("click", () => this.onOpen(this.sel.actor, this.sel.clip));
		this.hideBtn.addEventListener("click", () => this.toggleHide(this.sel.actor));
		this.splitBtn.addEventListener("click", () => {
			const a = this.getActors()[this.sel.actor];
			const at = tlClipAt(a.clips, this.frame);
			if (!at || at.k !== this.sel.clip) return;
			const k = tlSplit(a.clips, this.frame);
			if (k < 0) return;
			this.sel.clip = k;
			this.changed();
		});
		this.deleteBtn.addEventListener("click", () => {
			const a = this.getActors()[this.sel.actor];
			if (!a || a.clips.length < 2) return;
			a.clips.splice(this.sel.clip, 1);
			this.sel.clip = Math.min(this.sel.clip, a.clips.length - 1);
			this.changed();
		});
		this.zoomOut.addEventListener("click", () => { tlSetZoom(-1); this.render(); });
		this.zoomIn.addEventListener("click", () => { tlSetZoom(1); this.render(); });
	}

	get clip() {
		return this.getActors()[this.sel.actor]?.clips[this.sel.clip];
	}

	/** Frames of the longest avatar: the scene length. */
	get total() {
		return Math.max(1, ...this.getActors().map((a) => a.clips.reduce((n, c) => n + c.frames, 0)));
	}

	changed() {
		this.onChange();
		this.render();
	}

	/** Keep the selection on a clip that exists. */
	fixSelection() {
		const actors = this.getActors();
		this.sel.actor = Math.max(0, Math.min(this.sel.actor, actors.length - 1));
		const a = actors[this.sel.actor];
		this.sel.clip = Math.max(0, Math.min(this.sel.clip, (a?.clips.length ?? 1) - 1));
	}

	/** Hide or show an avatar in the preview, then draw the tracks again. */
	toggleHide(i) {
		this.onToggleHide(i);
		this.render();
	}

	/** Scroll the tracks so a frame is in the middle. */
	bindOverview() {
		const ov = this.overview;
		const go = (e) => {
			const r = this.ovTrack.getBoundingClientRect();
			const f = ((e.clientX - r.left) / r.width) * this.total;
			const view = this.scroll.clientWidth - tlHead();
			this.scroll.scrollLeft = f * tlFw() - view / 2;
		};
		ov.addEventListener("pointerdown", (e) => {
			if (e.button !== 0) return;
			e.preventDefault();
			tlCapture(ov, e.pointerId);
			go(e);
			const end = () => {
				ov.removeEventListener("pointermove", go);
				ov.removeEventListener("pointerup", end);
				ov.removeEventListener("pointercancel", end);
			};
			ov.addEventListener("pointermove", go);
			ov.addEventListener("pointerup", end);
			ov.addEventListener("pointercancel", end);
		});
	}

	/** Bars of the overview: one thin bar for each avatar, as long as its clips. */
	renderOverview() {
		const actors = this.getActors(), total = this.total;
		this.ovBars.innerHTML = "";
		actors.forEach((a, i) => {
			const own = a.clips.reduce((n, c) => n + c.frames, 0);
			const bar = tlEl("i", "tl-ov-bar");
			bar.style.width = `${(own / total) * 100}%`;
			if (i === this.sel.actor) bar.classList.add("sel");
			if (this.isHidden(i)) bar.classList.add("off");
			this.ovBars.append(bar);
		});
		this.updateOverview();
	}

	/** Move the red box of the overview to the part the tracks show. */
	updateOverview() {
		const total = this.total, fw = tlFw();
		const view = Math.max(0, this.scroll.clientWidth - tlHead());
		const from = Math.max(0, this.scroll.scrollLeft / fw);
		const size = Math.min(total - from, view / fw);
		this.ovView.style.left = `${(from / total) * 100}%`;
		this.ovView.style.width = `${Math.max(0, (size / total) * 100)}%`;
	}

	/** Select a clip of an avatar, for example from the card view. */
	select(actor, clip = 0) {
		this.sel = { actor, clip };
		this.render();
	}

	render() {
		this.fixSelection();
		const actors = this.getActors(), fps = this.getFps(), fw = tlFw();
		const total = this.total;
		const keepScroll = this.scroll.scrollLeft;
		this.scroll.innerHTML = "";
		const inner = tlEl("div", "tl-inner");
		const ruler = tlEl("div", "tl-row tl-row-ruler");
		ruler.append(tlEl("div", "tl-title", "Frame"), tlRuler(total, fps, (f) => this.seek(f)));
		inner.append(ruler);

		actors.forEach((a, ai) => {
			const r = tlEl("div", "tl-row tl-row-track");
			const title = tlEl("div", "tl-title tl-track-title");
			title.append(tlEl("span", "tl-num", String(ai + 1)), tlEl("span", "tl-name", a.name || `Avatar ${ai + 1}`));
			const hidden = this.isHidden(ai);
			const who = a.name || `avatar ${ai + 1}`;
			const eye = tlButton(hidden ? "eyeOff" : "eye", hidden ? `Show ${who} in the preview` : `Hide ${who} in the preview`,
				hidden ? "Show this avatar in the preview again" : "Hide this avatar in the preview. The GIF still has it", true);
			eye.classList.add("tl-eye");
			eye.setAttribute("aria-pressed", String(hidden));
			eye.addEventListener("click", () => this.toggleHide(ai));
			title.append(eye);
			if (hidden) r.classList.add("is-hidden");
			const lane = tlEl("div", "tl-lane tl-clips");
			lane.style.width = `${total * fw}px`;
			let own = 0;
			a.clips.forEach((c, ci) => {
				const isSel = ai === this.sel.actor && ci === this.sel.clip;
				const b = tlBlock(c, ci, isSel, `${a.name || `Avatar ${ai + 1}`}, clip ${ci + 1}`);
				b.addEventListener("click", () => {
					this.sel = { actor: ai, clip: ci };
					this.render();
				});
				lane.append(b);
				own += c.frames;
			});
			if (own < total) {
				const hold = tlEl("span", "tl-hold", total - own >= 12 ? "Keeps last pose" : "");
				hold.style.width = `${(total - own) * fw}px`;
				hold.dataset.tip = `Keeps its last pose for ${total - own} ${total - own === 1 ? "frame" : "frames"}, until the scene ends`;
				lane.append(hold);
			}
			tlBindBlocks(lane, {
				clips: () => a.clips,
				canDrag: (i) => ai === this.sel.actor && i === this.sel.clip,
				onTrimLive: (i, n) => {
					a.clips[i].frames = n;
					this.render();
				},
				onTrim: () => this.changed(),
				onMove: (from, to) => {
					if (from === to) return this.render();
					tlMoveItem(a.clips, from, to);
					this.sel = { actor: ai, clip: to };
					this.changed();
				},
			});
			r.append(title, lane);
			inner.append(r);
		});

		this.playhead = tlPlayhead();
		inner.append(this.playhead);
		this.scroll.append(inner);
		this.scroll.scrollLeft = keepScroll;
		this.zoomOut.disabled = tlZoom === 0;
		this.zoomIn.disabled = tlZoom === TL_ZOOMS.length - 1;
		this.renderQuick();
		this.renderOverview();
		this.setFrame(Math.min(this.frame, total - 1));
	}

	renderQuick() {
		const a = this.getActors()[this.sel.actor], c = this.clip;
		if (!a || !c) return;
		this.quickTitle.textContent = "";
		this.quickTitle.append(tlEl("span", "tl-quick-who", a.name || `Avatar ${this.sel.actor + 1}`),
			tlEl("span", "", ` Clip ${this.sel.clip + 1} · ${clipSummary(c)}`));
		if (document.activeElement !== this.qFrames) this.qFrames.value = String(c.frames);
		this.qPose.value = c.pose;
		this.qFace.value = c.gesture;
		this.deleteBtn.disabled = a.clips.length < 2;
		const hidden = this.isHidden(this.sel.actor);
		this.hideBtn.innerHTML = TL_ICON[hidden ? "eyeOff" : "eye"];
		this.hideBtn.append(tlEl("span", "tl-btn-text", hidden ? "Show in preview" : "Hide in preview"));
		this.hideBtn.setAttribute("aria-pressed", String(hidden));
	}

	seek(f) {
		this.setFrame(f);
		this.onSeek(f);
	}

	/** Move the playhead to a frame. Cheap: called on every preview frame. */
	setFrame(f) {
		this.frame = f;
		const total = this.total, fps = this.getFps();
		if (this.playhead) this.playhead.style.left = `${tlHead() + f * tlFw()}px`;
		this.readout.textContent = `Frame ${f + 1} / ${total} · ${(f / fps).toFixed(2)} s`;
		this.ovHead.style.left = `${(f / total) * 100}%`;
		const a = this.getActors()[this.sel.actor];
		const at = a ? tlClipAt(a.clips, f) : null;
		this.splitBtn.disabled = !at || at.k !== this.sel.clip || at.offset === 0;
	}
}
