/**
 * Guide page behaviour.
 *
 * 1. Each example list shows its first 3 rows of cards. The number of cards
 *    in a row depends on the screen width. A "See all" button shows the
 *    rest. Without JavaScript all cards stay visible.
 * 2. A group scene preview gets larger on mouse hover (computers) or on a
 *    click or tap (all devices), so the small avatars are easy to see.
 * 3. Section headings stick under the top bar while their section scrolls
 *    by (CSS position: sticky). This sets --guide-sticky-top to the top bar
 *    height, because the top bar is sticky only on wide screens.
 *
 * Limits: on a phone the card is already about as wide as the screen, so a
 * tap makes the preview only a little larger, or not at all.
 */
(() => {
	const VISIBLE_ROWS = 3;
	const MARGIN_PX = 12;
	const MIN_ZOOM = 1.5;

	/* ---------- 3. Sticky section headings ---------- */
	const bar = document.querySelector(".topbar");
	const setStickyTop = () => {
		const sticky = bar && getComputedStyle(bar).position === "sticky";
		// element.style is allowed by the page CSP; a style="" attribute is not.
		document.documentElement.style.setProperty("--guide-sticky-top", sticky ? `${bar.offsetHeight}px` : "0px");
	};
	setStickyTop();
	if (bar) new ResizeObserver(setStickyTop).observe(bar);
	window.addEventListener("resize", setStickyTop);

	/* ---------- 1. See more ---------- */
	/** @type {(() => void)[]} */
	const relayouts = [];
	document.querySelectorAll(".example-grid").forEach((list, n) => {
		const cards = [...list.children];
		const total = cards.length;
		list.id ||= `example-list-${n + 1}`;
		list.classList.add("is-collapsed");

		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "btn see-more";
		btn.setAttribute("aria-controls", list.id);

		/** Cards per row now: the grid has one track per column. */
		const columns = () =>
			Math.max(1, getComputedStyle(list).gridTemplateColumns.split(" ").filter(Boolean).length);

		const render = () => {
			const limit = VISIBLE_ROWS * columns();
			cards.forEach((li, i) => li.classList.toggle("is-extra", i >= limit));
			const open = !list.classList.contains("is-collapsed");
			btn.hidden = total <= limit;
			btn.setAttribute("aria-expanded", String(open));
			btn.textContent = open ? "Show fewer examples" : `See all ${total} examples`;
			btn.dataset.tip = open
				? `Show only the first ${VISIBLE_ROWS} rows of examples`
				: `Show the other ${total - limit} examples`;
		};
		btn.addEventListener("click", () => {
			list.classList.toggle("is-collapsed");
			render();
			// After "Show fewer" the page gets shorter: keep the button in view.
			btn.scrollIntoView({ block: "nearest" });
		});
		list.after(btn);
		render();
		relayouts.push(render);
	});
	window.addEventListener("resize", () => relayouts.forEach((f) => f()));

	/* ---------- 2. Enlarge group scene previews ---------- */
	const canHover = matchMedia("(hover: hover) and (pointer: fine)");
	/** @type {HTMLButtonElement | null} */
	let zoomed = null;
	let pinned = false;

	/** Top edge that the enlarged image must stay under (the sticky top bar). */
	function topLimit() {
		const bar = document.querySelector(".topbar");
		if (!bar || getComputedStyle(bar).position !== "sticky") return 0;
		return Math.max(0, bar.getBoundingClientRect().bottom);
	}

	/**
	 * Scale the image so the GIF shows at a whole-pixel size (1x, 2x...), but
	 * keep all of it inside the window.
	 * @param {HTMLButtonElement} btn
	 * @returns {boolean} False when the image cannot get larger.
	 */
	function layout(btn) {
		const img = btn.querySelector("img");
		if (!img || !img.naturalWidth) return false;
		const w = img.offsetWidth, h = img.offsetHeight;
		const fit = Math.min(w / img.naturalWidth, h / img.naturalHeight);
		// Whole-pixel GIF size: at least 1x, and at least MIN_ZOOM x the card size.
		const content = Math.max(1, Math.ceil(fit * MIN_ZOOM - 0.001));
		let s = content / fit;
		const vw = document.documentElement.clientWidth, vh = window.innerHeight;
		const top = topLimit() + MARGIN_PX;
		s = Math.min(s, (vw - 2 * MARGIN_PX) / w, (vh - top - MARGIN_PX) / h);
		if (s < 1.08) return false;

		const r = btn.getBoundingClientRect();
		const W = w * s, H = h * s;
		const left = r.left + w / 2 - W / 2, topEdge = r.top + h / 2 - H / 2;
		let dx = 0, dy = 0;
		if (left < MARGIN_PX) dx = MARGIN_PX - left;
		else if (left + W > vw - MARGIN_PX) dx = vw - MARGIN_PX - (left + W);
		if (topEdge < top) dy = top - topEdge;
		else if (topEdge + H > vh - MARGIN_PX) dy = vh - MARGIN_PX - (topEdge + H);
		btn.style.setProperty("--zoom", s.toFixed(3));
		btn.style.setProperty("--zoom-x", `${Math.round(dx)}px`);
		btn.style.setProperty("--zoom-y", `${Math.round(dy)}px`);
		return true;
	}

	function open(btn, pin) {
		if (zoomed && zoomed !== btn) close();
		if (!layout(btn)) return;
		zoomed = btn;
		pinned = pin;
		btn.classList.add("is-zoomed");
		btn.setAttribute("aria-pressed", "true");
	}

	function close() {
		if (!zoomed) return;
		zoomed.classList.remove("is-zoomed");
		zoomed.setAttribute("aria-pressed", "false");
		zoomed = null;
		pinned = false;
	}

	document.querySelectorAll(".example-grid-wide .example-card > img").forEach((img) => {
		const title = img.closest(".example-card")?.querySelector("h3")?.textContent ?? "this scene";
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "card-zoom";
		btn.setAttribute("aria-pressed", "false");
		btn.setAttribute("aria-label", `Enlarge the preview of ${title}`);
		img.replaceWith(btn);
		btn.append(img);

		btn.addEventListener("pointerenter", (e) => {
			if (e.pointerType === "mouse" && canHover.matches && !pinned) open(btn, false);
		});
		btn.addEventListener("pointerleave", (e) => {
			if (e.pointerType === "mouse" && zoomed === btn && !pinned) close();
		});
		btn.addEventListener("click", () => {
			// Click or tap keeps the preview large until the next click.
			if (zoomed === btn && pinned) close();
			else open(btn, true);
		});
	});

	document.addEventListener("pointerdown", (e) => {
		if (zoomed && !zoomed.contains(/** @type {Node} */ (e.target))) close();
	});
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape") close();
	});
	window.addEventListener("scroll", () => zoomed && layout(zoomed), { passive: true });
	window.addEventListener("resize", close);
})();
