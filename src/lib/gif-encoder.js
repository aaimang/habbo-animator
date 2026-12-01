/**
 * Small GIF89a encoder for avatar animations.
 *
 * No dependencies. Uses one global palette of 255 colours plus one
 * transparent index. Habbo avatar frames have few colours, so the palette
 * is usually exact. With more than 255 colours, the encoder groups colours
 * into 4-bit buckets and keeps the 255 most used buckets.
 */

const GIF_TRANSPARENT_INDEX = 255;

/**
 * Build a palette and an index map for a list of RGBA frames.
 * @param {ImageData[]} frames Frames with the same width and height.
 * @param {number} alphaCutoff Pixels with alpha below this value become transparent (0-255).
 * @returns {{ palette: Uint8Array, indexFrames: Uint8Array[] }} Palette is 256*3 bytes.
 */
function gifQuantize(frames, alphaCutoff = 128) {
	/** @type {Map<number, number>} rgb (24 bit) -> pixel count */
	const counts = new Map();
	for (const f of frames) {
		const d = f.data;
		for (let i = 0; i < d.length; i += 4) {
			if (d[i + 3] < alphaCutoff) continue;
			const rgb = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
			counts.set(rgb, (counts.get(rgb) || 0) + 1);
		}
	}

	/** @type {number[]} */
	let colours;
	/** @type {(rgb: number) => number} */
	let lookup;

	if (counts.size <= 255) {
		colours = [...counts.keys()];
		const map = new Map(colours.map((c, i) => [c, i]));
		lookup = (rgb) => map.get(rgb);
	} else {
		// Bucket by 4 bits per channel, keep the 255 most used buckets.
		const buckets = new Map();
		for (const [rgb, n] of counts) {
			const key = ((rgb >> 20) & 0xf) << 8 | ((rgb >> 12) & 0xf) << 4 | ((rgb >> 4) & 0xf);
			const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
			b.n += n;
			b.r += ((rgb >> 16) & 0xff) * n;
			b.g += ((rgb >> 8) & 0xff) * n;
			b.b += (rgb & 0xff) * n;
			buckets.set(key, b);
		}
		const top = [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 255);
		colours = top.map((b) => (Math.round(b.r / b.n) << 16) | (Math.round(b.g / b.n) << 8) | Math.round(b.b / b.n));
		const cache = new Map();
		lookup = (rgb) => {
			let idx = cache.get(rgb);
			if (idx !== undefined) return idx;
			const r = (rgb >> 16) & 0xff, g = (rgb >> 8) & 0xff, b = rgb & 0xff;
			let best = 0, bestD = Infinity;
			for (let i = 0; i < colours.length; i++) {
				const c = colours[i];
				const dr = r - ((c >> 16) & 0xff), dg = g - ((c >> 8) & 0xff), db = b - (c & 0xff);
				const dist = dr * dr * 2 + dg * dg * 4 + db * db * 3;
				if (dist < bestD) { bestD = dist; best = i; }
			}
			cache.set(rgb, best);
			return best;
		};
	}

	const palette = new Uint8Array(256 * 3);
	colours.forEach((c, i) => {
		palette[i * 3] = (c >> 16) & 0xff;
		palette[i * 3 + 1] = (c >> 8) & 0xff;
		palette[i * 3 + 2] = c & 0xff;
	});

	const indexFrames = frames.map((f) => {
		const d = f.data;
		const out = new Uint8Array(f.width * f.height);
		for (let p = 0, i = 0; i < d.length; p++, i += 4) {
			out[p] = d[i + 3] < alphaCutoff
				? GIF_TRANSPARENT_INDEX
				: lookup((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
		}
		return out;
	});

	return { palette, indexFrames };
}

/**
 * LZW-compress 8-bit indices into GIF sub-blocks.
 * @param {Uint8Array} indices Palette indices (0-255).
 * @param {number[]} out Byte array to append to.
 */
function gifLzw(indices, out) {
	const minCodeSize = 8;
	const clearCode = 1 << minCodeSize;
	const eoiCode = clearCode + 1;
	out.push(minCodeSize);

	const block = [];
	let bitBuf = 0, bitCount = 0;
	const flushByte = (byte) => {
		block.push(byte);
		if (block.length === 255) {
			out.push(255, ...block);
			block.length = 0;
		}
	};
	let codeSize = minCodeSize + 1;
	const emit = (code) => {
		bitBuf |= code << bitCount;
		bitCount += codeSize;
		while (bitCount >= 8) {
			flushByte(bitBuf & 0xff);
			bitBuf >>>= 8;
			bitCount -= 8;
		}
	};

	/** @type {Map<number, number>} (prefixCode << 8 | byte) -> code */
	let dict = new Map();
	let nextCode = eoiCode + 1;
	emit(clearCode);

	let prefix = indices[0];
	for (let i = 1; i < indices.length; i++) {
		const k = indices[i];
		const key = (prefix << 8) | k;
		const found = dict.get(key);
		if (found !== undefined) {
			prefix = found;
			continue;
		}
		emit(prefix);
		if (nextCode < 4096) {
			dict.set(key, nextCode++);
			if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
		} else {
			emit(clearCode);
			dict = new Map();
			nextCode = eoiCode + 1;
			codeSize = minCodeSize + 1;
		}
		prefix = k;
	}
	emit(prefix);
	emit(eoiCode);
	if (bitCount > 0) flushByte(bitBuf & 0xff);
	if (block.length) out.push(block.length, ...block);
	out.push(0);
}

/**
 * Encode RGBA frames as an animated GIF.
 * @param {ImageData[]} frames Frames with the same size.
 * @param {object} [opts]
 * @param {number} [opts.delayMs=125] Time each frame shows, in milliseconds. GIF stores 1/100 s.
 * @param {number} [opts.loops=0] Repeat count. 0 means loop forever.
 * @returns {Blob} image/gif blob.
 */
function encodeGif(frames, { delayMs = 125, loops = 0 } = {}) {
	if (!frames.length) throw new Error("No frames to encode.");
	const { width, height } = frames[0];
	const { palette, indexFrames } = gifQuantize(frames);
	const delayCs = Math.max(2, Math.round(delayMs / 10));

	/** @type {number[]} */
	const out = [];
	const u16 = (v) => out.push(v & 0xff, (v >> 8) & 0xff);
	const str = (s) => { for (const ch of s) out.push(ch.charCodeAt(0)); };

	str("GIF89a");
	u16(width);
	u16(height);
	out.push(0xf7, 0, 0); // global table, 8 bits colour, 256 entries
	for (const b of palette) out.push(b);

	// Netscape loop extension.
	out.push(0x21, 0xff, 11);
	str("NETSCAPE2.0");
	out.push(3, 1);
	u16(loops);
	out.push(0);

	// With no transparent pixels, a frame can keep the frame before it
	// (disposal 1) and store only the rectangle that changed. Unchanged pixels
	// in that rectangle become transparent. A floor or a solid background then
	// costs almost nothing after the first frame. A transparent background
	// cannot use this: GIF cannot clear a kept pixel back to transparent.
	const opaque = indexFrames.every((idx) => !idx.includes(GIF_TRANSPARENT_INDEX));

	indexFrames.forEach((idx, i) => {
		let x0 = 0, y0 = 0, w = width, h = height, data = idx;
		if (opaque && i > 0) {
			const prev = indexFrames[i - 1];
			let minX = width, minY = height, maxX = -1, maxY = -1;
			for (let y = 0, p = 0; y < height; y++) {
				for (let x = 0; x < width; x++, p++) {
					if (idx[p] !== prev[p]) {
						if (x < minX) minX = x;
						if (x > maxX) maxX = x;
						if (y < minY) minY = y;
						if (y > maxY) maxY = y;
					}
				}
			}
			if (maxX < 0) { minX = minY = maxX = maxY = 0; } // no change: one kept pixel
			x0 = minX; y0 = minY; w = maxX - minX + 1; h = maxY - minY + 1;
			data = new Uint8Array(w * h);
			for (let y = 0; y < h; y++) {
				for (let x = 0; x < w; x++) {
					const p = (y + y0) * width + x + x0;
					data[y * w + x] = idx[p] === prev[p] ? GIF_TRANSPARENT_INDEX : idx[p];
				}
			}
		}
		// Graphic control: disposal 1 (keep) for opaque frames, 2 (clear) otherwise. Transparency on.
		out.push(0x21, 0xf9, 4, ((opaque ? 1 : 2) << 2) | 1);
		u16(delayCs);
		out.push(GIF_TRANSPARENT_INDEX, 0);
		// Image descriptor, no local table.
		out.push(0x2c);
		u16(x0); u16(y0); u16(w); u16(h);
		out.push(0);
		gifLzw(data, out);
	});
	out.push(0x3b);
	return new Blob([new Uint8Array(out)], { type: "image/gif" });
}
