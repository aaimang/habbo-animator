#!/usr/bin/env node
/**
 * Technical SEO for the static site in src/: build the sitemap and check the pages.
 *
 *   node tools/seo.mjs build   Write src/sitemap.xml from the public pages.
 *   node tools/seo.mjs check   Check every public page, sitemap.xml and robots.txt.
 *                              Exits with code 1 when a check fails.
 *
 * A public page is any src/*.html file that does not have
 * <meta name="robots" content="noindex">. The site has no login, admin or
 * private pages; a page you want to keep out of search gets that meta tag,
 * and the next build leaves it out of the sitemap.
 * lastmod is the date of the last git commit that changed the page.
 * No dependencies: Node 18 or newer and git.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The live site. Every canonical URL and sitemap URL starts with it. */
const SITE = "https://aaimang.github.io/habbo-animator/";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
/** og:description should fit in a link preview (the site rules use 160 characters). */
const MAX_DESC = 160;

/** Read a <meta name|property="key" content="..."> value, or null. */
function meta(html, key) {
	const re = new RegExp(`<meta\\s+(?:name|property)="${key.replace(/[:.]/g, "\\$&")}"\\s+content="([^"]*)"`, "i");
	return html.match(re)?.[1] ?? null;
}

/** All src/*.html pages with their public URL and HTML. */
function pages() {
	return readdirSync(SRC)
		.filter((f) => f.endsWith(".html"))
		.sort((a, b) => (a === "index.html" ? -1 : b === "index.html" ? 1 : a.localeCompare(b)))
		.map((file) => {
			const html = readFileSync(join(SRC, file), "utf8");
			return {
				file,
				html,
				url: SITE + (file === "index.html" ? "" : file),
				noindex: /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html),
			};
		});
}

/**
 * Date (YYYY-MM-DD) of the last commit that changed a file. A file with
 * changes that are not committed yet, a new file, or no git gives today.
 */
function lastmod(file) {
	const today = new Date().toISOString().slice(0, 10);
	const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
	try {
		if (git("status", "--porcelain", "--", join("src", file))) return today;
		return git("log", "-1", "--format=%cs", "--", join("src", file)) || today;
	} catch {
		return today;
	}
}

function build() {
	const pub = pages().filter((p) => !p.noindex);
	const rows = pub.map((p) => `  <url><loc>${p.url}</loc><lastmod>${lastmod(p.file)}</lastmod></url>`);
	const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.join("\n")}\n</urlset>\n`;
	writeFileSync(join(SRC, "sitemap.xml"), xml);
	console.log(`Wrote src/sitemap.xml with ${pub.length} pages:`);
	for (const p of pub) console.log(`  ${p.url}`);
	const skipped = pages().filter((p) => p.noindex);
	if (skipped.length) console.log(`Left out (noindex): ${skipped.map((p) => p.file).join(", ")}`);
}

function check() {
	const errors = [];
	const fail = (file, msg) => errors.push(`${file}: ${msg}`);
	const all = pages();
	const pub = all.filter((p) => !p.noindex);
	const seen = { title: new Map(), description: new Map() };

	for (const p of pub) {
		const h = p.html;
		const title = h.match(/<title>([^<]*)<\/title>/i)?.[1]?.trim();
		const desc = meta(h, "description");
		const canonical = h.match(/<link\s+rel="canonical"\s+href="([^"]*)"/i)?.[1];
		if (!/<html\s+lang="[a-z-]+"/i.test(h)) fail(p.file, "no lang on <html>");
		if (!/<meta\s+name="viewport"/i.test(h)) fail(p.file, "no viewport meta tag");
		if (!title) fail(p.file, "no <title>");
		if (!desc) fail(p.file, "no meta description");
		else if (desc.length > MAX_DESC) fail(p.file, `meta description is ${desc.length} characters (max ${MAX_DESC})`);
		for (const [k, v] of [["title", title], ["description", desc]]) {
			if (!v) continue;
			if (seen[k].has(v)) fail(p.file, `same ${k} as ${seen[k].get(v)}`);
			seen[k].set(v, p.file);
		}
		if (canonical !== p.url) fail(p.file, `canonical is ${canonical ?? "missing"}, expected ${p.url}`);
		if (meta(h, "og:url") !== p.url) fail(p.file, `og:url must be ${p.url}`);
		for (const k of ["og:type", "og:title", "og:description", "og:image", "og:image:alt", "og:site_name", "twitter:card"]) {
			if (!meta(h, k)) fail(p.file, `no ${k}`);
		}
		const ogDesc = meta(h, "og:description");
		if (ogDesc && ogDesc.length > MAX_DESC) fail(p.file, `og:description is ${ogDesc.length} characters (max ${MAX_DESC})`);
		if (meta(h, "og:image") && !meta(h, "og:image").startsWith("https://")) fail(p.file, "og:image must be an absolute https URL");

		// Crawlable content: the main text is in the HTML itself, not added by JavaScript.
		const main = h.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? "";
		const h1 = main.match(/<h1[^>]*>/gi) ?? [];
		if (h1.length !== 1) fail(p.file, `<main> has ${h1.length} <h1> elements (expected 1)`);
		const text = main.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
		if (text.length < 300) fail(p.file, `<main> has only ${text.length} characters of text without JavaScript`);
	}

	// sitemap.xml must list every public page and nothing else.
	const sitemap = readFileSync(join(SRC, "sitemap.xml"), "utf8");
	const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
	for (const p of pub) if (!locs.includes(p.url)) fail("sitemap.xml", `missing ${p.url} (run: node tools/seo.mjs build)`);
	for (const loc of locs) if (!pub.some((p) => p.url === loc)) fail("sitemap.xml", `lists ${loc}, which is not a public page`);

	const robots = readFileSync(join(SRC, "robots.txt"), "utf8");
	if (!robots.includes(`Sitemap: ${SITE}sitemap.xml`)) fail("robots.txt", "no Sitemap line for the sitemap");
	if (/^Disallow:\s*\/\s*$/m.test(robots)) fail("robots.txt", "a group blocks the whole site");

	if (errors.length) {
		console.error(`SEO check failed (${errors.length}):`);
		for (const e of errors) console.error(`  - ${e}`);
		process.exit(1);
	}
	console.log(`SEO check passed: ${pub.length} public pages, sitemap and robots.txt OK.`);
}

const cmd = process.argv[2];
if (cmd === "build") build();
else if (cmd === "check") check();
else {
	console.error("Use: node tools/seo.mjs build | check");
	process.exit(2);
}
