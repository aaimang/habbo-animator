/**
 * Preview size: "Fit" or "100%" for the preview canvas of a page.
 *
 * Fit shows the whole GIF in the preview box. It never makes the GIF larger
 * than its real size. Then:
 * - If each GIF pixel gets 1 or more screen pixels, Fit rounds down to a
 *   whole number of screen pixels, so pixels stay sharp. It does this only
 *   when the preview keeps at least 80% of its size (PREVIEW_CRISP_KEEP).
 *   Phones and Retina screens (devicePixelRatio 2 or 3) have more such steps.
 * - If a GIF pixel gets less than 1 screen pixel (a wide scene on a phone),
 *   sharp scaling would drop whole rows of pixels, so the preview uses smooth
 *   scaling instead. The GIF file is not affected.
 *
 * 100% shows the real GIF pixels (1 CSS pixel per GIF pixel). A large GIF
 * scrolls inside the preview box, which has a height limit so the page
 * controls stay on screen.
 *
 * The choice is saved for both pages. A label says the scale in use, for
 * example "Shown at 67%". The GIF file never changes.
 * Limits: the browser's own pinch zoom can still make the preview soft.
 */

const PREVIEW_SIZE_KEY = "habbo-animator:preview-size";
/** Use the sharp scale only if it keeps this share of the Fit size. */
const PREVIEW_CRISP_KEEP = 0.8;

/**
 * Connect the size switch to a preview.
 * @param {object} o
 * @param {HTMLElement} o.stage The preview box (scrolls at 100%).
 * @param {HTMLCanvasElement} o.canvas The preview canvas. Its width and height are the GIF size.
 * @param {HTMLElement} o.mount Element that gets the label and the switch.
 * @param {() => number} o.maxHeight Highest preview height in CSS pixels for Fit.
 * @returns {{ update: () => void }}
 */
function bindPreviewSize({ stage, canvas, mount, maxHeight }) {
	let actual = localStorage.getItem(PREVIEW_SIZE_KEY) === "actual";

	const label = document.createElement("span");
	label.className = "preview-scale";
	label.setAttribute("aria-live", "polite");
	const group = document.createElement("div");
	group.className = "tl-switch preview-switch";
	group.setAttribute("role", "group");
	group.setAttribute("aria-label", "Preview size");
	const make = (text, tip, isActual) => {
		const b = document.createElement("button");
		b.type = "button";
		b.textContent = text;
		b.dataset.tip = tip;
		b.addEventListener("click", () => {
			if (actual === isActual) return;
			actual = isActual;
			localStorage.setItem(PREVIEW_SIZE_KEY, actual ? "actual" : "fit");
			update();
			// Start in the middle of a large GIF, not in an empty corner.
			if (actual) {
				stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
				stage.scrollTop = (stage.scrollHeight - stage.clientHeight) / 2;
			}
		});
		return b;
	};
	const fitBtn = make("Fit", "Show the whole GIF in the preview", false);
	const fullBtn = make("100%", "Show the GIF at its real size. A large GIF scrolls inside the preview", true);
	group.append(fitBtn, fullBtn);
	mount.append(label, group);

	let last = "";
	function update() {
		const w = canvas.width, h = canvas.height;
		if (!w || !h) return;
		const cs = getComputedStyle(stage);
		const room = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
		const fit = Math.min(1, room / w, maxHeight() / h);
		const dpr = window.devicePixelRatio || 1;
		let scale = 1;
		if (!actual) {
			// Whole screen pixels per GIF pixel keep the pixels sharp.
			const k = Math.floor(fit * dpr + 1e-6);
			scale = k >= 1 && k / dpr >= fit * PREVIEW_CRISP_KEEP ? k / dpr : fit;
		}
		const smooth = scale * dpr < 1 - 1e-6;
		const key = `${w}x${h}@${scale}:${actual}`;
		if (key === last) return;
		last = key;
		stage.classList.toggle("is-actual", actual);
		canvas.classList.toggle("is-smooth", smooth);
		canvas.style.width = `${Math.round(w * scale * 100) / 100}px`;
		canvas.style.height = `${Math.round(h * scale * 100) / 100}px`;
		label.textContent = `Shown at ${Math.round(scale * 100)}%`;
		fitBtn.setAttribute("aria-pressed", String(!actual));
		fullBtn.setAttribute("aria-pressed", String(actual));
	}

	// The page sets canvas.width and height when the GIF size changes.
	new MutationObserver(update).observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });
	// The box width changes with the window, a phone turn, or the layout.
	let raf = 0;
	const later = () => {
		cancelAnimationFrame(raf);
		raf = requestAnimationFrame(() => {
			last = "";
			update();
		});
	};
	new ResizeObserver(later).observe(stage);
	addEventListener("resize", later);
	update();
	return { update };
}
