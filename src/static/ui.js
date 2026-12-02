/**
 * Shared tooltips for every page.
 *
 * An element with a data-tip attribute (or a title, which is moved to
 * data-tip so the browser does not show its own tooltip too) shows a small
 * tooltip on mouse hover and on keyboard focus. One listener on the document
 * covers buttons that other scripts add later.
 *
 * Limits: touch screens have no hover, so a tap does not show the tooltip.
 * The accessible name of each control stays in its text or aria-label.
 */
(() => {
	const SHOW_DELAY_MS = 350;
	const HIDE_DELAY_MS = 120;
	const GAP_PX = 8;

	const tip = document.createElement("div");
	tip.className = "tooltip";
	tip.id = "tooltip";
	tip.setAttribute("role", "tooltip");
	tip.hidden = true;
	document.body.append(tip);

	/** @type {HTMLElement | null} */
	let current = null;
	let showTimer = 0;
	let hideTimer = 0;

	/**
	 * The tooltip target for an event target, or null.
	 * @param {EventTarget | null} node
	 * @returns {HTMLElement | null}
	 */
	function targetOf(node) {
		if (!(node instanceof Element)) return null;
		const el = node.closest("[data-tip], [title]");
		if (!(el instanceof HTMLElement) || el === tip || tip.contains(el)) return null;
		if (el.hasAttribute("title")) {
			if (!el.dataset.tip) el.dataset.tip = el.title;
			el.removeAttribute("title");
		}
		return el.dataset.tip ? el : null;
	}

	/** Put the tooltip above the target, or below it when there is no room. */
	function place(el) {
		const r = el.getBoundingClientRect();
		const t = tip.getBoundingClientRect();
		const vw = document.documentElement.clientWidth;
		let top = r.top - t.height - GAP_PX;
		let below = false;
		if (top < GAP_PX) {
			top = r.bottom + GAP_PX;
			below = true;
		}
		const left = Math.min(Math.max(GAP_PX, r.left + r.width / 2 - t.width / 2), vw - t.width - GAP_PX);
		tip.style.top = `${Math.round(top + window.scrollY)}px`;
		tip.style.left = `${Math.round(left + window.scrollX)}px`;
		tip.classList.toggle("below", below);
		tip.style.setProperty("--arrow-x", `${Math.round(r.left + r.width / 2 - left)}px`);
	}

	function show(el) {
		clearTimeout(hideTimer);
		current = el;
		tip.textContent = el.dataset.tip;
		tip.hidden = false;
		place(el);
	}

	function hide() {
		clearTimeout(showTimer);
		tip.hidden = true;
		current = null;
	}

	function hideSoon() {
		clearTimeout(showTimer);
		clearTimeout(hideTimer);
		hideTimer = setTimeout(hide, HIDE_DELAY_MS);
	}

	document.addEventListener("pointerover", (e) => {
		if (e.pointerType === "touch") return;
		if (e.target === tip || tip.contains(/** @type {Node} */ (e.target))) {
			// The pointer moved onto the tooltip: keep it open (WCAG 1.4.13).
			clearTimeout(hideTimer);
			return;
		}
		const el = targetOf(e.target);
		if (el === current) {
			clearTimeout(hideTimer);
			return;
		}
		clearTimeout(showTimer);
		if (!el) return hideSoon();
		showTimer = setTimeout(() => show(el), current ? 0 : SHOW_DELAY_MS);
	});
	document.addEventListener("pointerout", (e) => {
		if (e.pointerType === "touch") return;
		if (!e.relatedTarget || !(e.relatedTarget instanceof Node) || !document.contains(e.relatedTarget)) hideSoon();
	});
	document.addEventListener("focusin", (e) => {
		const el = targetOf(e.target);
		if (el && /** @type {Element} */ (e.target).matches(":focus-visible")) show(el);
		else hide();
	});
	document.addEventListener("focusout", hide);
	document.addEventListener("pointerdown", hide);
	document.addEventListener("keydown", (e) => {
		if (e.key === "Escape" && !tip.hidden) hide();
	});
	// The target moves on scroll and may slide under the pointer or out of view: close.
	window.addEventListener("scroll", () => current && hide(), { passive: true });
	window.addEventListener("resize", hide);
})();
