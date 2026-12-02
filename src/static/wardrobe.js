/**
 * Outfit wardrobe: a floating panel that keeps figure codes you like.
 *
 * The wardrobe saves only text (the figure code and a name) in localStorage.
 * It does not save images. The icons are Habbo imager URLs, and the browser
 * HTTP cache keeps those images. The page script must set
 * window.WARDROBE_HOST before this file loads:
 *
 *   targets(): string[]                  Names of the avatars on the page.
 *   active(): number                     Avatar to use now, or -1 to ask.
 *   source(i): { hotel, mode, value }    Look of avatar i (figure or Habbo name).
 *   apply(i, figure): void               Give avatar i this figure code.
 *   setActive?(i): void                  Make avatar i the one that looks go to.
 *   mark?(i): void                       Highlight avatar i on the page (-1: none).
 *
 * The page sends the event "wardrobe:target" on document when the avatar
 * list or the active avatar changes, so the "Looks go to" line stays true.
 * It sends "wardrobe:loaded" when the avatar images loaded without an error:
 * then each avatar that uses a Habbo name is saved here by itself (once per
 * outfit), so its look stays available without a new lookup.
 *
 * Drag the round button to move it. When you let go, it snaps to the nearest
 * side edge (left or right) and keeps its height. The panel opens toward the
 * middle, above or below the button, where there is more room. Without a
 * drag: arrow keys on the button, or the "Move" button in the panel.
 *
 * Limits: the looks stay in one browser on one device. A private window or
 * "clear site data" removes them. A look saved from a Habbo name is the
 * figure that the name had at that time.
 */
(() => {
	const host = window.WARDROBE_HOST;
	if (!host) return;

	const STORE_KEY = "habbo-animator:wardrobe:v1";
	const OPEN_KEY = "habbo-animator:wardrobe:open";
	const SPOT_KEY = "habbo-animator:wardrobe:spot";
	/** Arrow Up / Down on the round button moves it this part of the free height. */
	const KEY_STEP = 0.1;
	/** A pointer that moves less than this (px) is a click, not a drag. */
	const DRAG_THRESHOLD_PX = 6;
	/** How long the "Deleted … Undo" message stays, in ms. */
	const UNDO_MS = 20000;
	/** Wait after a load before auto-save, so a half-typed name that happens to exist is not saved. */
	const AUTO_SAVE_DELAY_MS = 3000;
	const MAX_LOOKS = 40;
	const MAX_NAME = 30;
	const MAX_FIGURE = 400;
	/** Hold time in ms before a touch shows the large preview. */
	const LONG_PRESS_MS = 450;
	const GAP_PX = 10;
	const FIGURE_RE = /^[A-Za-z0-9.-]+$/;

	/**
	 * @typedef {object} Look
	 * @property {string} id Random id, used only inside the page.
	 * @property {string} name Name that the user sees and can change.
	 * @property {string} figure Figure code.
	 * @property {string} hotel Hotel of the Habbo name, or of the page, when saved.
	 * @property {number} addedAt Save time in ms since 1970.
	 */

	const newId = () => Math.random().toString(36).slice(2, 8);

	/** @returns {Look[]} The saved looks. Bad entries are dropped. */
	function load() {
		try {
			const list = JSON.parse(localStorage.getItem(STORE_KEY));
			if (!Array.isArray(list)) return [];
			return list
				.filter((l) => l && typeof l.figure === "string" && FIGURE_RE.test(l.figure) && l.figure.length <= MAX_FIGURE)
				.slice(0, MAX_LOOKS)
				.map((l) => ({
					id: String(l.id || newId()),
					name: String(l.name ?? "Look").slice(0, MAX_NAME),
					figure: l.figure,
					hotel: String(l.hotel || "com"),
					addedAt: Number(l.addedAt) || Date.now(),
				}));
		} catch {
			return [];
		}
	}

	let looks = load();
	const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(looks));

	/** Imager URL of a look. All hotels draw a figure code the same, so use .com. */
	function imageUrl(figure, { head = false } = {}) {
		const p = new URLSearchParams({ figure, direction: "2", head_direction: "2", size: head ? "n" : "l" });
		if (head) p.set("headonly", "1");
		return `https://www.habbo.com/habbo-imaging/avatarimage?${p}`;
	}

	/* ---------- DOM ---------- */
	const root = document.createElement("div");
	root.className = "wardrobe";
	root.innerHTML = `
		<section class="wardrobe-panel" id="wardrobe-panel" aria-labelledby="wardrobe-title" hidden>
			<div class="wardrobe-head">
				<h2 id="wardrobe-title">Wardrobe</h2>
				<span class="wardrobe-count"></span>
				<button type="button" class="look-tool wardrobe-move" data-tip="Move the wardrobe to the other side. You can also drag the round button, or use the arrow keys on it.">
					<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3 9 6M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>
				</button>
			</div>
			<button type="button" class="btn wardrobe-save" data-tip="Keep the look of your avatar in this browser">
				<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Save current look
			</button>
			<p class="hint wardrobe-target" hidden>
				<span class="wardrobe-target-text"></span>
				<button type="button" class="link-btn wardrobe-target-change" data-tip="Choose the avatar that gets the looks you click">Change</button>
			</p>
			<div class="wardrobe-pick" hidden>
				<p class="hint wardrobe-pick-text"></p>
				<div class="wardrobe-pick-list"></div>
				<button type="button" class="btn wardrobe-pick-cancel">Cancel</button>
			</div>
			<p class="hint wardrobe-status" role="status" aria-live="polite"></p>
			<ul class="wardrobe-list"></ul>
			<p class="hint wardrobe-empty">No saved looks yet. Make a look, then select "Save current look".</p>
		</section>
		<button type="button" class="btn wardrobe-toggle" aria-controls="wardrobe-panel" aria-expanded="false">
			<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7a2 2 0 1 1 2-2c0 1.2-2 1.6-2 3v1l9 6.5a1.4 1.4 0 0 1-.8 2.5H3.8a1.4 1.4 0 0 1-.8-2.5L12 9"/></svg>
			<span class="visually-hidden">Wardrobe</span>
		</button>`;
	document.body.append(root);

	const zoom = document.createElement("div");
	zoom.className = "look-zoom";
	zoom.setAttribute("aria-hidden", "true");
	zoom.hidden = true;
	zoom.innerHTML = `<img alt="" width="128" height="220"><span></span>`;
	document.body.append(zoom);

	const $ = (sel) => root.querySelector(sel);
	const ui = {
		panel: $(".wardrobe-panel"),
		toggle: $(".wardrobe-toggle"),
		move: $(".wardrobe-move"),
		count: $(".wardrobe-count"),
		save: $(".wardrobe-save"),
		target: $(".wardrobe-target"),
		targetText: $(".wardrobe-target-text"),
		targetChange: $(".wardrobe-target-change"),
		pick: $(".wardrobe-pick"),
		pickText: $(".wardrobe-pick-text"),
		pickList: $(".wardrobe-pick-list"),
		pickCancel: $(".wardrobe-pick-cancel"),
		status: $(".wardrobe-status"),
		list: $(".wardrobe-list"),
		empty: $(".wardrobe-empty"),
	};

	/* ---------- Open and close ---------- */
	function setOpen(open) {
		ui.panel.hidden = !open;
		ui.toggle.setAttribute("aria-expanded", String(open));
		ui.toggle.dataset.tip = open
			? "Close the wardrobe. Drag to move it"
			: "Open the wardrobe of saved looks. Drag to move it";
		root.classList.toggle("is-open", open);
		localStorage.setItem(OPEN_KEY, open ? "1" : "");
		if (open) {
			render();
			updateTarget();
		} else {
			hideZoom();
			closePick();
			host.mark?.(-1);
		}
	}
	ui.toggle.addEventListener("click", () => {
		// The click that ends a drag must not open or close the panel.
		if (dragged) {
			dragged = false;
			return;
		}
		setOpen(ui.panel.hidden);
	});

	/* ---------- Place: drag the button, or use the keys and "Move" ----------
	 * The button sits on the left or the right edge, at any height. The height
	 * is saved as a fraction (0 = top, 1 = bottom) of the free height, so a
	 * smaller window cannot put the button off screen.
	 */
	/** @type {{ side: "left" | "right", y: number }} */
	let spot = loadSpot();
	let drag = null;
	let dragged = false;
	/** True when the panel opens below the button (the button is high up). */
	let opensDown = false;

	function loadSpot() {
		try {
			const s = JSON.parse(localStorage.getItem(SPOT_KEY));
			if (s && (s.side === "left" || s.side === "right") && Number.isFinite(s.y)) {
				return { side: s.side, y: Math.min(1, Math.max(0, s.y)) };
			}
		} catch {
			// Bad saved data: use the default place.
		}
		return { side: "right", y: 1 };
	}

	/** Top and bottom limits (px) of the button top: under the top bar, above the window bottom. */
	function range() {
		const bar = document.querySelector(".topbar");
		const edge = parseFloat(getComputedStyle(root).getPropertyValue("--wardrobe-edge")) || 16;
		const min = (bar ? bar.getBoundingClientRect().height : 0) + edge;
		// The home bar of a phone (CSS sets scroll-margin-bottom to its height).
		const safe = parseFloat(getComputedStyle(root).scrollMarginBottom) || 0;
		const max = Math.max(min, window.innerHeight - edge - safe - ui.toggle.offsetHeight);
		return { min, max, edge, safe };
	}

	/** Put the button at the saved spot, and open the panel to the side with more room. */
	function place() {
		const { min, max, edge, safe } = range();
		const top = Math.round(min + spot.y * (max - min));
		const h = ui.toggle.offsetHeight;
		const gap = parseFloat(getComputedStyle(root).rowGap) || 12;
		const below = window.innerHeight - edge - safe - (top + h) - gap;
		const above = top - gap - (min - edge) - edge;
		opensDown = below > above;
		root.classList.toggle("at-left", spot.side === "left");
		root.classList.toggle("at-right", spot.side === "right");
		root.classList.toggle("opens-down", opensDown);
		root.style.top = opensDown ? `${top}px` : "";
		root.style.bottom = opensDown ? "" : `${Math.round(window.innerHeight - top - h)}px`;
		root.style.setProperty("--wardrobe-room", `${Math.max(160, Math.round(opensDown ? below : above))}px`);
		ui.move.setAttribute("aria-label", `Move the wardrobe to the ${spot.side === "left" ? "right" : "left"} edge`);
		hideZoom();
	}

	function setSpot(next) {
		spot = { side: next.side, y: Math.min(1, Math.max(0, next.y)) };
		localStorage.setItem(SPOT_KEY, JSON.stringify(spot));
		place();
	}

	ui.move.addEventListener("click", () => {
		setSpot({ ...spot, side: spot.side === "left" ? "right" : "left" });
		ui.move.focus();
	});
	// Keyboard: arrow keys on the round button move it, as a drag does.
	ui.toggle.addEventListener("keydown", (e) => {
		const step = { ArrowUp: -KEY_STEP, ArrowDown: KEY_STEP }[e.key];
		if (step) setSpot({ ...spot, y: spot.y + step });
		else if (e.key === "ArrowLeft") setSpot({ ...spot, side: "left" });
		else if (e.key === "ArrowRight") setSpot({ ...spot, side: "right" });
		else return;
		e.preventDefault();
	});

	ui.toggle.addEventListener("pointerdown", (e) => {
		if (e.button !== 0) return;
		const r = ui.toggle.getBoundingClientRect();
		drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: r.left + r.width / 2, top: r.top, moving: false };
		dragged = false;
		// Capture now: a fast drag leaves the button before the first move event.
		ui.toggle.setPointerCapture(e.pointerId);
	});
	ui.toggle.addEventListener("pointermove", (e) => {
		if (!drag || e.pointerId !== drag.id) return;
		const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
		if (!drag.moving) {
			if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
			drag.moving = true;
			root.classList.add("is-dragging");
			hideZoom();
		}
		ui.toggle.style.transform = `translate(${dx}px, ${dy}px)`;
	});
	function endDrag(e, cancel) {
		if (!drag || e.pointerId !== drag.id) return;
		const moved = drag.moving;
		const cx = drag.cx + e.clientX - drag.x, top = drag.top + e.clientY - drag.y;
		drag = null;
		if (!moved) return;
		dragged = true;
		// A click event comes after pointerup only on some browsers: clear the flag soon.
		setTimeout(() => { dragged = false; }, 0);
		ui.toggle.style.transform = "";
		if (!cancel) {
			const { min, max } = range();
			setSpot({
				side: cx < document.documentElement.clientWidth / 2 ? "left" : "right",
				y: max > min ? (top - min) / (max - min) : 1,
			});
		}
		// Keep "no transition" for one more frame, so the button does not slide
		// back from the drop point.
		requestAnimationFrame(() => root.classList.remove("is-dragging"));
	}
	ui.toggle.addEventListener("pointerup", (e) => endDrag(e, false));
	ui.toggle.addEventListener("pointercancel", (e) => endDrag(e, true));
	document.addEventListener("keydown", (e) => {
		if (e.key !== "Escape" || ui.panel.hidden) return;
		if (!zoom.hidden) return hideZoom();
		if (root.contains(document.activeElement) && !document.activeElement.matches(".look-rename-input")) {
			setOpen(false);
			ui.toggle.focus();
		}
	});

	/* ---------- Status ---------- */
	let undo = null;
	let undoTimer = 0;
	function setStatus(text, { error = false, onUndo = null } = {}) {
		clearTimeout(undoTimer);
		ui.status.textContent = text;
		ui.status.classList.toggle("error", error);
		undo = onUndo;
		if (onUndo) {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "link-btn";
			b.textContent = "Undo";
			b.addEventListener("click", () => {
				undo?.();
				setStatus("");
			});
			ui.status.append(" ", b);
			// After UNDO_MS the delete is final: remove the message and its Undo.
			undoTimer = setTimeout(() => setStatus(""), UNDO_MS);
		}
	}

	/* ---------- Choose an avatar (Group scene) ---------- */
	/**
	 * Run fn with the avatar to use. Ask the user first when the page has
	 * more than one avatar and none was edited last.
	 * @param {string} question
	 * @param {(i: number) => void} fn
	 */
	function withTarget(question, fn, { ask = false } = {}) {
		const names = host.targets();
		if (!names.length) return setStatus("Add an avatar first.", { error: true });
		const i = names.length === 1 ? 0 : host.active();
		if (!ask && i >= 0 && i < names.length) return fn(i);
		ui.pickText.textContent = question;
		ui.pickList.innerHTML = "";
		names.forEach((name, n) => {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "btn";
			if (n === i) b.setAttribute("aria-current", "true");
			b.textContent = `${n + 1}. ${name}`;
			b.addEventListener("click", () => {
				closePick();
				host.setActive?.(n);
				fn(n);
			});
			ui.pickList.append(b);
		});
		ui.pick.hidden = false;
		ui.pickList.firstElementChild?.focus();
	}
	function closePick() {
		ui.pick.hidden = true;
		ui.pickList.innerHTML = "";
	}
	ui.pickCancel.addEventListener("click", closePick);

	/* ---------- "Looks go to" line (pages with more than one avatar) ---------- */
	function updateTarget() {
		const names = host.targets();
		const many = names.length > 1;
		ui.target.hidden = !many;
		if (ui.panel.hidden) return;
		const i = many ? host.active() : -1;
		const known = i >= 0 && i < names.length;
		ui.targetText.textContent = known
			? `Looks go to: ${i + 1}. ${names[i]}`
			: "Looks go to: you choose each time.";
		ui.targetChange.textContent = known ? "Change" : "Choose";
		host.mark?.(known ? i : -1);
	}
	ui.targetChange.addEventListener("click", () => {
		withTarget("Send looks to which avatar?", () => setStatus(""), { ask: true });
	});
	document.addEventListener("wardrobe:target", updateTarget);

	/* ---------- Save ---------- */
	/**
	 * The figure code of a look source. A Habbo name is looked up with the
	 * public users API of its hotel.
	 * @returns {Promise<string>}
	 */
	async function figureOf(src) {
		const value = (src.value || "").trim();
		if (!value) throw new Error(src.mode === "user" ? "Type a Habbo name first." : "Paste a figure code first.");
		if (src.mode !== "user") return value;
		const url = `https://www.habbo.${src.hotel}/api/public/users?name=${encodeURIComponent(value)}`;
		let res;
		try {
			res = await fetch(url);
		} catch {
			throw new Error("Could not reach Habbo. Try again in a moment.");
		}
		if (res.status === 404) throw new Error(`No Habbo with the name ${value} on habbo.${src.hotel}.`);
		if (!res.ok) throw new Error(`Habbo did not give the look (error ${res.status}).`);
		const data = await res.json();
		if (!data.figureString) throw new Error(`Habbo did not give the look of ${value}.`);
		return data.figureString;
	}

	/**
	 * Add a look unless the same figure is saved already.
	 * @returns {{ look: Look, added: boolean } | null} Null when the wardrobe is full.
	 */
	function addLook(figure, name, hotel) {
		const same = looks.find((l) => l.figure === figure);
		if (same) return { look: same, added: false };
		if (looks.length >= MAX_LOOKS) return null;
		// A new outfit of a name that is saved already: "alynva 2", "alynva 3"...
		let unique = name.slice(0, MAX_NAME);
		for (let n = 2; looks.some((l) => l.name === unique); n++) {
			unique = `${name.slice(0, MAX_NAME - String(n).length - 1)} ${n}`;
		}
		const look = { id: newId(), name: unique, figure, hotel: hotel || "com", addedAt: Date.now() };
		looks.unshift(look);
		save();
		if (!ui.panel.hidden) render();
		return { look, added: true };
	}

	/* ---------- Auto-save looks of Habbo names ---------- */
	/** "hotel:name" pairs looked up in this page visit, so each name calls Habbo once. */
	const autoChecked = new Set();
	let autoTimer = 0;

	/** The Habbo names (with hotel) that the avatars on the page use now. */
	function currentNames() {
		return host.targets()
			.map((_, i) => host.source(i))
			.filter((src) => src.mode === "user" && src.value.trim())
			.map((src) => ({ hotel: src.hotel || "com", name: src.value.trim() }));
	}

	async function autoSave() {
		for (const { hotel, name } of currentNames()) {
			const key = `${hotel}:${name.toLowerCase()}`;
			if (autoChecked.has(key)) continue;
			autoChecked.add(key);
			let figure;
			try {
				figure = await figureOf({ hotel, mode: "user", value: name });
			} catch {
				// No such name or Habbo did not answer: try again on the next visit.
				autoChecked.delete(key);
				continue;
			}
			if (!FIGURE_RE.test(figure) || figure.length > MAX_FIGURE) continue;
			const res = addLook(figure, name, hotel);
			if (!res?.added) continue;
			setStatus(`Saved the look of ${name} from Habbo.`);
			if (!ui.panel.hidden) flash(res.look.id);
			// Show on the closed button that a look was added.
			ui.toggle.classList.remove("has-new");
			void ui.toggle.offsetWidth;
			ui.toggle.classList.add("has-new");
		}
	}
	document.addEventListener("wardrobe:loaded", () => {
		clearTimeout(autoTimer);
		const names = JSON.stringify(currentNames());
		autoTimer = setTimeout(() => {
			// The name changed again since the load (the user still types): skip.
			if (JSON.stringify(currentNames()) === names) autoSave();
		}, AUTO_SAVE_DELAY_MS);
	});
	ui.toggle.addEventListener("animationend", () => ui.toggle.classList.remove("has-new"));

	ui.save.addEventListener("click", () => {
		if (looks.length >= MAX_LOOKS) {
			return setStatus(`The wardrobe is full (${MAX_LOOKS} looks). Delete a look first.`, { error: true });
		}
		withTarget("Save the look of which avatar?", async (i) => {
			const src = host.source(i);
			ui.save.disabled = true;
			setStatus(src.mode === "user" ? "Getting the look from Habbo…" : "");
			try {
				const figure = await figureOf(src);
				if (figure.length > MAX_FIGURE || !FIGURE_RE.test(figure)) {
					throw new Error("This figure code has characters that a figure code cannot have.");
				}
				// A Habbo name or a Group scene avatar name says who it is. One avatar has no name.
				const names = host.targets();
				const name = (src.mode === "user" ? src.value.trim() : names.length > 1 ? names[i] : "") || `Look ${looks.length + 1}`;
				const res = addLook(figure, name, src.hotel);
				if (!res) throw new Error(`The wardrobe is full (${MAX_LOOKS} looks). Delete a look first.`);
				if (!res.added) setStatus(`This look is already saved as "${res.look.name}".`);
				else setStatus(`Saved "${res.look.name}".`);
				render();
				flash(res.look.id);
			} catch (err) {
				setStatus(err.message, { error: true });
			} finally {
				ui.save.disabled = false;
			}
		});
	});

	/** Mark a look for a moment, so the user sees which one it is. */
	function flash(id) {
		const li = ui.list.querySelector(`[data-id="${id}"]`);
		if (!li) return;
		li.scrollIntoView({ block: "nearest" });
		li.classList.remove("is-flash");
		void li.offsetWidth;
		li.classList.add("is-flash");
	}

	/* ---------- List ---------- */
	function render() {
		ui.count.textContent = `${looks.length} / ${MAX_LOOKS}`;
		ui.empty.hidden = looks.length > 0;
		ui.list.innerHTML = "";
		for (const look of looks) {
			const li = document.createElement("li");
			li.className = "look";
			li.dataset.id = look.id;
			li.innerHTML = `
				<button type="button" class="look-use">
					<img alt="" width="54" height="62" loading="lazy" decoding="async" draggable="false">
				</button>
				<span class="look-name"></span>
				<div class="look-tools">
					<button type="button" class="look-tool" data-act="rename" data-tip="Rename this look">
						<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>
					</button>
					<button type="button" class="look-tool" data-act="delete" data-tip="Delete this look">
						<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
					</button>
				</div>`;
			li.querySelector("img").src = imageUrl(look.figure, { head: true });
			li.querySelector(".look-name").textContent = look.name;
			li.querySelector(".look-use").setAttribute("aria-label", `Use the look ${look.name}`);
			li.querySelector("[data-act=rename]").setAttribute("aria-label", `Rename ${look.name}`);
			li.querySelector("[data-act=delete]").setAttribute("aria-label", `Delete ${look.name}`);
			ui.list.append(li);
		}
	}

	const lookOf = (node) => looks.find((l) => l.id === node.closest(".look")?.dataset.id);

	ui.list.addEventListener("click", (e) => {
		const look = lookOf(e.target);
		if (!look) return;
		if (e.target.closest(".look-use")) {
			if (suppressClick) return;
			hideZoom();
			withTarget(`Use "${look.name}" for which avatar?`, (i) => {
				host.apply(i, look.figure);
				setStatus(`${host.targets()[i] || "Your avatar"} now wears "${look.name}".`);
			});
			return;
		}
		const act = e.target.closest("[data-act]")?.dataset.act;
		if (act === "delete") {
			const at = looks.indexOf(look);
			looks.splice(at, 1);
			save();
			render();
			setStatus(`Deleted "${look.name}".`, {
				onUndo: () => {
					looks.splice(Math.min(at, looks.length), 0, look);
					save();
					render();
				},
			});
		} else if (act === "rename") {
			startRename(e.target.closest(".look"), look);
		}
	});

	/** Put a text field in place of the name. Enter or leaving the field saves; Escape cancels. */
	function startRename(li, look) {
		const span = li.querySelector(".look-name");
		const input = document.createElement("input");
		input.className = "look-rename-input";
		input.maxLength = MAX_NAME;
		input.value = look.name;
		input.setAttribute("aria-label", "New name of the look");
		span.replaceWith(input);
		input.focus();
		input.select();
		let done = false;
		const finish = (keep) => {
			if (done) return;
			done = true;
			const name = input.value.trim().slice(0, MAX_NAME);
			if (keep && name) {
				look.name = name;
				save();
			}
			render();
			ui.list.querySelector(`[data-id="${look.id}"] [data-act=rename]`)?.focus();
		};
		input.addEventListener("keydown", (e) => {
			if (e.key === "Enter") finish(true);
			if (e.key === "Escape") finish(false);
		});
		input.addEventListener("blur", () => finish(true));
	}

	/* ---------- Large preview on hover or long press ---------- */
	const zoomImg = zoom.querySelector("img");
	const zoomName = zoom.querySelector("span");
	let suppressClick = false;
	let pressTimer = 0;

	function showZoom(btn) {
		const look = lookOf(btn);
		if (!look) return;
		zoomImg.src = imageUrl(look.figure);
		zoomName.textContent = look.name;
		zoom.hidden = false;
		// Beside the icon, on the side toward the middle of the window. With no
		// room there, above or below the icon.
		const r = btn.getBoundingClientRect();
		const z = zoom.getBoundingClientRect();
		const vw = document.documentElement.clientWidth;
		const onRight = spot.side === "right";
		let left = onRight ? r.left - z.width - GAP_PX : r.right + GAP_PX;
		let top = r.top + r.height / 2 - z.height / 2;
		if (left < GAP_PX || left + z.width > vw - GAP_PX) {
			left = Math.min(Math.max(GAP_PX, r.left + r.width / 2 - z.width / 2), vw - z.width - GAP_PX);
			top = opensDown ? r.bottom + GAP_PX : r.top - z.height - GAP_PX;
		}
		top = Math.min(Math.max(GAP_PX, top), window.innerHeight - z.height - GAP_PX);
		zoom.style.left = `${Math.round(left)}px`;
		zoom.style.top = `${Math.round(top)}px`;
	}
	function hideZoom() {
		clearTimeout(pressTimer);
		zoom.hidden = true;
	}

	ui.list.addEventListener("pointerover", (e) => {
		const btn = e.target.closest(".look-use");
		if (btn && e.pointerType === "mouse") showZoom(btn);
	});
	ui.list.addEventListener("pointerout", (e) => {
		const btn = e.target.closest(".look-use");
		if (btn && e.pointerType === "mouse" && !btn.contains(e.relatedTarget)) hideZoom();
	});
	ui.list.addEventListener("focusin", (e) => {
		const btn = e.target.closest(".look-use");
		if (btn && btn.matches(":focus-visible")) showZoom(btn);
	});
	ui.list.addEventListener("focusout", hideZoom);
	ui.list.addEventListener("pointerdown", (e) => {
		const btn = e.target.closest(".look-use");
		suppressClick = false;
		if (!btn || e.pointerType === "mouse") return;
		pressTimer = setTimeout(() => {
			suppressClick = true;
			showZoom(btn);
		}, LONG_PRESS_MS);
	});
	for (const type of ["pointerup", "pointercancel"]) {
		ui.list.addEventListener(type, (e) => {
			if (e.pointerType === "mouse") return;
			clearTimeout(pressTimer);
			if (suppressClick) setTimeout(hideZoom, 0);
		});
	}
	// A long press must not open the phone's "save image" menu.
	ui.list.addEventListener("contextmenu", (e) => {
		if (e.target.closest(".look-use")) e.preventDefault();
	});
	ui.list.addEventListener("scroll", hideZoom, { passive: true });
	window.addEventListener("scroll", hideZoom, { passive: true });
	window.addEventListener("resize", hideZoom);

	// Another tab changed the wardrobe: show the new list here too.
	window.addEventListener("storage", (e) => {
		if (e.key !== STORE_KEY) return;
		looks = load();
		if (!ui.panel.hidden) render();
	});

	window.addEventListener("resize", place);
	place();
	setOpen(localStorage.getItem(OPEN_KEY) === "1");
})();
