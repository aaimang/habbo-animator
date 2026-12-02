/**
 * Install the site as an app (PWA).
 *
 * Registers the service worker (sw.js) and shows the "Install app" button in
 * the footer when the browser says the site can be installed.
 *
 * Limits: only Chrome, Edge and Samsung Internet send the install event.
 * Safari (iPhone, iPad, Mac) and Firefox do not, so the button stays hidden
 * there; the guide tells iPhone users to use Share > Add to Home Screen.
 * A service worker needs HTTPS or localhost.
 */
(() => {
	if ("serviceWorker" in navigator) {
		window.addEventListener("load", () => {
			navigator.serviceWorker.register("sw.js").catch((err) => {
				console.warn("Service worker not registered:", err);
			});
		});
	}

	const button = /** @type {HTMLButtonElement | null} */ (document.getElementById("btn-install"));
	/** @type {(Event & { prompt(): Promise<void>, userChoice: Promise<{ outcome: string }> }) | null} */
	let deferred = null;

	window.addEventListener("beforeinstallprompt", (e) => {
		e.preventDefault();
		deferred = /** @type {any} */ (e);
		if (button) button.hidden = false;
	});

	window.addEventListener("appinstalled", () => {
		deferred = null;
		if (button) button.hidden = true;
	});

	button?.addEventListener("click", async () => {
		if (!deferred) return;
		const prompt = deferred;
		deferred = null;
		button.hidden = true;
		// The browser can only show its prompt one time per event. If the user
		// says no, the browser sends a new event later and the button comes back.
		await prompt.prompt();
	});
})();
