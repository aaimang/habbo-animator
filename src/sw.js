/**
 * Service worker: lets the site open with no network and makes it installable.
 *
 * Strategy for files of this site: network first, then the cache. A visitor who
 * is online always gets the newest deploy, so there is no cache version to bump.
 * With no network, the last copy in the cache is used.
 *
 * Files from other sites (the Habbo imager and the Habbo users API) are not
 * cached here: the browser handles them. So with no network the pages open,
 * but new avatar images cannot load.
 */
const CACHE = "habbo-animator-v1";

/** Files that make the pages work offline after the first visit. */
const SHELL = [
	"./",
	"index.html",
	"scene.html",
	"guide.html",
	"disclaimer.html",
	"site.webmanifest",
	"favicon.svg",
	"icon-192.png",
	"static/style.css",
	"static/app.js",
	"static/scene.js",
	"static/guide.js",
	"static/ui.js",
	"static/wardrobe.js",
	"static/pwa.js",
	"lib/gif-encoder.js",
	"lib/backgrounds.js",
	"lib/preview-size.js",
	"lib/hand-items.js",
	"lib/clip-renderer.js",
	"lib/clip-helpers.js",
	"lib/timeline-editor.js",
	"lib/clip-editor.js",
	"lib/preset-file.js",
	"lib/scene-renderer.js",
	"lib/scene-examples.js",
];

self.addEventListener("install", (event) => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then((cache) => cache.addAll(SHELL.map((p) => new Request(p, { cache: "reload" }))))
			.then(() => self.skipWaiting()),
	);
});

self.addEventListener("activate", (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
			.then(() => self.clients.claim()),
	);
});

self.addEventListener("fetch", (event) => {
	const req = event.request;
	if (req.method !== "GET") return;
	const url = new URL(req.url);
	if (url.origin !== self.location.origin) return;

	event.respondWith(
		fetch(req)
			.then((res) => {
				if (res.ok && res.type === "basic") {
					const copy = res.clone();
					event.waitUntil(caches.open(CACHE).then((cache) => cache.put(req, copy)));
				}
				return res;
			})
			.catch(async () => {
				const hit = await caches.match(req, { ignoreSearch: true });
				if (hit) return hit;
				// A page that was never opened before: show the main page instead.
				if (req.mode === "navigate") return (await caches.match("index.html")) || Response.error();
				return Response.error();
			}),
	);
});
