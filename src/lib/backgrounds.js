/**
 * Backgrounds: flat colours and small pixel textures for the GIF.
 *
 * A background value is a CSS hex colour ("#D5EDDF"), a texture key
 * ("paper"), or "" for transparent. Textures are drawn by code as a small
 * tile that repeats, so the site needs no image files and the CSP does not
 * change. Each texture uses only 2 or 3 flat colours: a GIF has at most 256
 * colours, and the avatars need most of them.
 *
 * Limits: a texture is always opaque. Speckles come from a fixed seed, so the
 * same settings always give the same GIF.
 */

/**
 * @typedef BackgroundTexture
 * @property {string} name Name in the menu.
 * @property {string} base Main colour, also used around the preview.
 * @property {number} size Tile width in GIF pixels at zoom 1.
 * @property {number} [height] Tile height in GIF pixels at zoom 1, if it is not the same as the width.
 * @property {boolean} [iso] Isometric floor tiles: the scene page lines them up with its own tile grid.
 * @property {(dot: (x: number, y: number, colour: string) => void, rand: () => number) => void} draw
 *   Draws the tile on top of the base colour, one GIF pixel at a time.
 * @property {(rect: (x: number, y: number, w: number, h: number, colour: string) => void, width: number, height: number) => void} [extra]
 *   Draws once on top of the repeated tiles, in GIF pixels (for example the notebook margin).
 */

/** @type {Record<string, BackgroundTexture>} */
const BACKGROUND_TEXTURES = {
	paper: {
		name: "Paper",
		base: "#F7F1E3",
		size: 32,
		draw(dot, rand) {
			for (let i = 0; i < 18; i++) dot(Math.floor(rand() * 32), Math.floor(rand() * 32), "#E6DCC4");
			for (let i = 0; i < 10; i++) dot(Math.floor(rand() * 32), Math.floor(rand() * 32), "#FFFBF2");
		},
	},
	notebook: {
		name: "Notebook",
		base: "#FBFAF5",
		size: 16,
		draw(dot) {
			for (let x = 0; x < 16; x++) dot(x, 15, "#C9DDF0");
		},
		extra(rect, width, height) {
			rect(Math.min(24, width - 1), 0, 1, height, "#E8A0A0");
		},
	},
	grid: {
		name: "Grid paper",
		base: "#F5F8F4",
		size: 16,
		draw(dot) {
			for (let i = 0; i < 16; i++) {
				dot(i, 0, "#D6E4D3");
				dot(0, i, "#D6E4D3");
			}
		},
	},
	kraft: {
		name: "Kraft",
		base: "#C9A57A",
		size: 32,
		draw(dot, rand) {
			// Short fibres that slope down one pixel every three pixels.
			for (let i = 0; i < 12; i++) {
				const x0 = Math.floor(rand() * 32), y0 = Math.floor(rand() * 32), len = 4 + Math.floor(rand() * 5);
				for (let k = 0; k < len; k++) dot(x0 + k, y0 + Math.floor(k / 3), "#BC976B");
			}
			for (let i = 0; i < 8; i++) dot(Math.floor(rand() * 32), Math.floor(rand() * 32), "#D4B48C");
		},
	},
	linen: {
		name: "Linen",
		base: "#EDE6D6",
		size: 8,
		draw(dot) {
			// Threads every 4 pixels, with a small break so the weave is not a flat grid.
			for (let i = 0; i < 8; i++) {
				if (i !== 2) dot(i, 0, "#E2D9C5");
				if (i !== 6) dot(i, 4, "#E2D9C5");
				if (i !== 5) dot(0, i, "#E2D9C5");
				if (i !== 1) dot(4, i, "#E2D9C5");
			}
		},
	},
	chalkboard: {
		name: "Chalkboard",
		base: "#2F4A3A",
		size: 48,
		draw(dot, rand) {
			// Soft smudges of 2 x 2 pixels and a little chalk dust.
			for (let i = 0; i < 14; i++) {
				const x = Math.floor(rand() * 48), y = Math.floor(rand() * 48);
				dot(x, y, "#3A5646");
				dot(x + 1, y, "#3A5646");
				dot(x, y + 1, "#3A5646");
				dot(x + 1, y + 1, "#3A5646");
			}
			for (let i = 0; i < 6; i++) dot(Math.floor(rand() * 48), Math.floor(rand() * 48), "#4A6656");
		},
	},
	sand: {
		name: "Beach sand",
		base: "#EBD7A8",
		size: 128,
		height: 64,
		iso: true,
		draw(dot, rand) {
			// Open sand with no tile edges. Low wind ripples run along the floor lines
			// (2 pixels across for each pixel down) with a small wave, then grains of sand.
			for (let i = 0; i < 12; i++) {
				const x0 = Math.floor(rand() * 128), y0 = Math.floor(rand() * 64), len = 12 + Math.floor(rand() * 14);
				for (let k = 0; k < len; k++) dot(x0 + k, y0 + Math.floor(k / 2) + Math.round(Math.sin(k / 3) * 0.6), "#DDC48E");
			}
			for (let i = 0; i < 70; i++) dot(Math.floor(rand() * 128), Math.floor(rand() * 64), "#DDC48E");
			for (let i = 0; i < 40; i++) dot(Math.floor(rand() * 128), Math.floor(rand() * 64), "#F6E8C6");
		},
	},
	grass: {
		name: "Forest grass",
		base: "#6A9A48",
		size: 128,
		height: 64,
		iso: true,
		draw(dot, rand) {
			// Open grass with no tile edges. Dark patches of shade first.
			for (let i = 0; i < 22; i++) {
				const x = Math.floor(rand() * 128), y = Math.floor(rand() * 64);
				for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2], [2, 2]]) dot(x + dx, y + dy, "#5A8739");
			}
			// Small dark green leaves that lie flat, leaning to the left or to the right.
			const leaves = [
				[[1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2], [3, 2], [4, 2]],
				[[2, 0], [3, 0], [1, 1], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2]],
			];
			for (let i = 0; i < 26; i++) {
				const x = Math.floor(rand() * 128), y = Math.floor(rand() * 64);
				for (const [dx, dy] of leaves[rand() < 0.5 ? 0 : 1]) dot(x + dx, y + dy, "#3F6A2C");
			}
			// Blades of grass with light tips, on top of the leaves.
			for (let i = 0; i < 90; i++) {
				const x = Math.floor(rand() * 128), y = Math.floor(rand() * 64);
				dot(x, y + 2, "#5A8739");
				dot(x, y + 1, "#5A8739");
				dot(x + (rand() < 0.5 ? -1 : 1), y, "#88B862");
			}
		},
	},
	marbleLight: {
		name: "Marble, light",
		base: "#EEEBE6",
		size: 128,
		height: 64,
		iso: true,
		draw(dot, rand) {
			marbleTiles(dot, rand, "#D6D1CA", "#C4BEB5");
		},
	},
	marbleDark: {
		name: "Marble, dark",
		base: "#2E3138",
		size: 128,
		height: 64,
		iso: true,
		draw(dot, rand) {
			marbleTiles(dot, rand, "#474B54", "#1C1E23");
		},
	},
	woodPlanks: {
		name: "Oak planks",
		base: "#C8945A",
		size: 128,
		height: 64,
		iso: true,
		draw(dot, rand) {
			// 4 planks across each floor tile. Each plank is 1 or 2 tiles long, and the
			// joints of side-by-side planks are at other places.
			isoLines(dot, (u, v) => {
				const p = Math.floor(u * 4), n = ((p % 8) + 8) % 8;
				const len = n % 2 ? 1 : 2;
				return `${p},${Math.floor(v / len + n * 0.37)}`;
			}, "#A8743E");
			// Grain: short lines along the planks (2 pixels across for each pixel down).
			for (let i = 0; i < 40; i++) {
				const x = Math.floor(rand() * 128), y = Math.floor(rand() * 64), len = 3 + Math.floor(rand() * 4);
				for (let k = 0; k < len; k++) {
					dot(x - 2 * k, y + k, "#BA8650");
					dot(x - 2 * k - 1, y + k, "#BA8650");
				}
			}
		},
	},
	woodParquet: {
		name: "Walnut parquet",
		base: "#6B4430",
		size: 128,
		height: 64,
		iso: true,
		draw(dot, rand) {
			// Basket weave: each floor tile has 2 x 2 blocks of 3 strips, and the strips
			// turn in every other block. Strip lines are softer than the block lines.
			isoLines(dot, (u, v) => {
				const bu = Math.floor(u * 2), bv = Math.floor(v * 2);
				return `${bu},${bv},${(bu + bv) % 2 ? Math.floor(v * 6) : Math.floor(u * 6)}`;
			}, "#5C3A28");
			isoLines(dot, (u, v) => `${Math.floor(u * 2)},${Math.floor(v * 2)}`, "#4A2D1D");
			for (let i = 0; i < 80; i++) dot(Math.floor(rand() * 128), Math.floor(rand() * 64), "#7C5139");
		},
	},
	snow: {
		name: "Snow",
		base: "#F2F6FA",
		size: 128,
		height: 64,
		iso: true,
		draw(dot, rand) {
			// Small lumps of snow: a flat 2:1 oval with a soft shadow on its lower edge.
			for (let i = 0; i < 26; i++) {
				const cx = Math.floor(rand() * 128), cy = Math.floor(rand() * 64), r = 3 + Math.floor(rand() * 4);
				for (let dx = -2 * r; dx <= 2 * r; dx++) {
					const h = Math.round(Math.sqrt(Math.max(0, r * r - (dx / 2) ** 2)) / 2);
					dot(cx + dx, cy + h, "#DCE6EF");
					if (Math.abs(dx) < r) dot(cx + dx, cy - h, "#FFFFFF");
				}
			}
			for (let i = 0; i < 40; i++) dot(Math.floor(rand() * 128), Math.floor(rand() * 64), "#FFFFFF");
		},
	},
};

/**
 * Draw isometric stone tiles like a Habbo floor, with veins and grout lines.
 *
 * Each tile is a diamond of 64 x 32 pixels, the size of one Habbo floor tile.
 * The 128 x 64 texture tile holds 8 diamonds (4 whole, 8 halves and 4
 * quarters), so the veins do not repeat on every tile. The diamond with its
 * left corner at (0, 16) has its centre at (32, 16).
 * @param {(x: number, y: number, colour: string) => void} dot
 * @param {() => number} rand
 * @param {string} vein Colour of the veins in the stone.
 * @param {string} grout Colour of the lines between the tiles.
 */
function marbleTiles(dot, rand, vein, grout) {
	// Veins wander along the floor lines: 2 pixels across for each pixel up or down.
	for (let i = 0; i < 10; i++) {
		let x = Math.floor(rand() * 128), y = Math.floor(rand() * 64);
		const dir = rand() < 0.5 ? 1 : -1, len = 14 + Math.floor(rand() * 20);
		for (let k = 0; k < len; k++) {
			dot(x, y, vein);
			x += 1;
			if (k % 2 === 1) y += dir;
			if (rand() < 0.12) y -= dir;
		}
	}
	// Grout: the same stepped 2:1 lines that Habbo draws round each floor tile.
	for (let x = 0; x < 128; x++) {
		const a = Math.floor(x / 2);
		for (const k of [0, 32]) {
			dot(x, 16 + a + k, grout);
			dot(x, 15 - a + k, grout);
		}
	}
}

/**
 * Floor tile position of a pixel in a 128 x 64 isometric texture tile.
 *
 * Uses the same grid as marbleTiles: the tile with its left corner at
 * (0, 16) and its centre at (32, 16) covers u and v from 0 to 1.
 * @param {number} x Pixel column.
 * @param {number} y Pixel row.
 * @returns {[number, number]} u goes down-right along the floor, v goes down-left. 1 = one tile.
 */
function isoUV(x, y) {
	const a = (x + 0.5 - 32) / 32, b = (y + 0.5 - 16) / 16;
	return [(a + b) / 2 + 0.5, (b - a) / 2 + 0.5];
}

/**
 * Draw a line pixel where an area changes from one pixel to the pixel below it.
 *
 * Isometric lines then step 2 pixels across for each pixel down, like Habbo floors.
 * @param {(x: number, y: number, colour: string) => void} dot
 * @param {(u: number, v: number) => string} area Name of the area (plank, block or tile) at a floor position.
 * @param {string} colour Line colour.
 */
function isoLines(dot, area, colour) {
	for (let y = 0; y < 64; y++) {
		for (let x = 0; x < 128; x++) {
			if (area(...isoUV(x, y)) !== area(...isoUV(x, y + 1))) dot(x, y, colour);
		}
	}
}

/**
 * A small fixed-seed random number generator (mulberry32).
 * @param {number} seed
 * @returns {() => number} Numbers from 0 (included) to 1 (not included).
 */
function backgroundRandom(seed) {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** @type {Map<string, HTMLCanvasElement>} Tiles by "key@zoom". */
const backgroundTiles = new Map();

/**
 * The repeating tile of a texture at a zoom, made once and then reused.
 * @param {string} key Texture key.
 * @param {number} zoom Whole-number pixel zoom.
 */
function backgroundTile(key, zoom) {
	const id = `${key}@${zoom}`;
	let tile = backgroundTiles.get(id);
	if (tile) return tile;
	const t = BACKGROUND_TEXTURES[key];
	tile = document.createElement("canvas");
	const h = t.height ?? t.size;
	tile.width = t.size * zoom;
	tile.height = h * zoom;
	const ctx = /** @type {CanvasRenderingContext2D} */ (tile.getContext("2d"));
	ctx.fillStyle = t.base;
	ctx.fillRect(0, 0, tile.width, tile.height);
	// Pixels past the edge wrap round, so fibres and smudges join up across tiles.
	t.draw((x, y, colour) => {
		ctx.fillStyle = colour;
		const wrap = (v, n) => ((v % n) + n) % n;
		ctx.fillRect(wrap(x, t.size) * zoom, wrap(y, h) * zoom, zoom, zoom);
	}, backgroundRandom(key.length * 7919 + t.size));
	backgroundTiles.set(id, tile);
	return tile;
}

/**
 * The colour to show around the preview canvas for a background value.
 * @param {string} bg Background value.
 * @returns {string} A CSS colour, or "" for transparent.
 */
function backgroundBase(bg) {
	return BACKGROUND_TEXTURES[bg]?.base ?? (bg || "");
}

/**
 * Fill the whole canvas with a background. Does nothing for transparent.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string|null} bg Background value.
 * @param {number} zoom Whole-number pixel zoom, so a texture keeps its look at every GIF zoom.
 * @param {{ x: number, y: number, scale: number } | null} [grid] The scene floor: canvas pixel position
 *   of the centre of tile (0, 0), and the avatar scale (1 normal, 2 large). With it, isometric
 *   textures line up with the scene tiles and grow with large avatars.
 */
function paintBackground(ctx, bg, zoom = 1, grid = null) {
	if (!bg) return;
	const c = ctx.canvas;
	const t = BACKGROUND_TEXTURES[bg];
	if (!t) {
		ctx.fillStyle = bg;
		ctx.fillRect(0, 0, c.width, c.height);
		return;
	}
	const onGrid = !!(t.iso && grid);
	const tileZoom = onGrid ? zoom * grid.scale : zoom;
	const pattern = /** @type {CanvasPattern} */ (ctx.createPattern(backgroundTile(bg, tileZoom), "repeat"));
	if (onGrid) {
		// Move the pattern so that a diamond centre (32, 16) sits on the centre of tile (0, 0).
		pattern.setTransform(new DOMMatrix([1, 0, 0, 1, Math.round(grid.x - 32 * tileZoom), Math.round(grid.y - 16 * tileZoom)]));
	}
	ctx.fillStyle = pattern;
	ctx.fillRect(0, 0, c.width, c.height);
	if (t.extra) {
		t.extra((x, y, w, h, colour) => {
			ctx.fillStyle = colour;
			ctx.fillRect(x * zoom, y * zoom, w * zoom, h * zoom);
		}, Math.ceil(c.width / zoom), Math.ceil(c.height / zoom));
	}
}
