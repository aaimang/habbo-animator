/**
 * Example group scenes for the Group scene page.
 *
 * Tiles: x grows down-right (direction 2), y grows down-left (direction 4).
 * All scenes are 48 or 50 frames at 8 fps. Every actor ends where it starts,
 * so each GIF loops with no jump. Needs lib/clip-helpers.js first.
 */

/** Figure codes checked in the imager. Names say how the avatar looks. */
const FIGURES = {
	redShirt: "hr-893-61.hd-180-1.ch-215-96.lg-280-93.sh-290-101",
	orangeTop: "hr-515-33.hd-600-1.ch-635-70.lg-716-66-62.sh-735-68",
	witchHat: "hr-802-40.hd-180-1.ch-3030-1408.lg-3023-64.sh-4159-64-1408.ha-3843-1408-64.ea-3484.cc-4184-64-1408.cp-3284-64",
	whiteShirt: "hr-893-45.hd-180-3.ch-215-62.lg-280-110.sh-290-62",
	blueTop: "hr-515-45.hd-600-3.ch-635-82.lg-716-110-62.sh-735-62",
	blondHair: "hr-893-31.hd-180-8.ch-215-73.lg-280-82.sh-290-91",
};

/** One-tile step per walk direction, in tiles. */
const TILE_DELTA = { 0: [0, -1], 2: [1, 0], 4: [0, 1], 6: [-1, 0] };

/**
 * A closed walk path, started at a later point. Use it to make several
 * avatars follow each other on the same loop.
 * @param {[number, number][]} sides Path as [direction, frames] pairs.
 * @param {number} phase Frames to skip at the start (the actor is this far ahead).
 * @param {[number, number]} origin Tile where the path starts.
 * @param {object} o Extra clip values for every clip (sign, hand item, face...).
 * @returns {{ tile: [number, number], clips: PageClip[] }}
 */
function loopPath(sides, phase, origin, o = {}) {
	const tileFrames = 4;
	// Start tile: walk `phase` frames along the path.
	let [tx, ty] = origin, left = phase;
	for (const [dir, frames] of sides) {
		const n = Math.min(left, frames);
		tx += (TILE_DELTA[dir][0] * n) / tileFrames;
		ty += (TILE_DELTA[dir][1] * n) / tileFrames;
		left -= n;
		if (!left) break;
	}
	// Clips: the rest of the path, then the start of it.
	const head = [], tail = [];
	let pos = 0;
	for (const [dir, frames] of sides) {
		const a = Math.max(0, Math.min(frames, phase - pos));
		if (a > 0) tail.push(walk(dir, a, o));
		if (frames - a > 0) head.push(walk(dir, frames - a, o));
		pos += frames;
	}
	return { tile: [tx, ty], clips: [...head, ...tail] };
}

const SQUARE = [[2, 12], [4, 12], [6, 12], [0, 12]];

/** @type {Record<string, { label: string, note: string, actors: SceneActor[] }>} */
const SCENES = {
	"say-hi": {
		label: "Two friends say hi",
		note: "Two avatars walk in from both sides, stop face to face, wave in turn, talk, then walk away.",
		actors: [
			{
				name: "Red shirt", mode: "figure", value: FIGURES.redShirt, tile: [0, 0],
				clips: [
					walk(2, 8), stand(2, 2),
					stand(2, 8, { wave: true, gesture: "sml" }),
					stand(2, 8, { gesture: "sml" }),
					stand(2, 8, { gesture: "spk" }),
					stand(2, 6, { gesture: "sml" }),
					blink("stand", 2), stand(2, 1),
					walk(6, 8),
				],
			},
			{
				name: "Orange top", mode: "figure", value: FIGURES.orangeTop, tile: [6, 0],
				clips: [
					walk(6, 8), stand(6, 2),
					stand(6, 8, { gesture: "sml" }),
					stand(6, 8, { wave: true, gesture: "sml" }),
					stand(6, 8, { gesture: "sml" }),
					stand(6, 6, { gesture: "spk" }),
					stand(6, 1), blink("stand", 6),
					walk(2, 8),
				],
			},
		],
	},
	"cafe": {
		label: "Café chat",
		note: "Two friends sit with drinks, sip and talk in turn. A third walks past with a cup and waves at them.",
		actors: [
			{
				name: "Red shirt", mode: "figure", value: FIGURES.redShirt, tile: [1, 0],
				clips: [
					sit(2, 8, { hand: "carry", handItem: CUP }),
					sit(2, 6, { hand: "drink", handItem: CUP }),
					sit(2, 8, { hand: "carry", handItem: CUP, gesture: "spk" }),
					sit(2, 8, { hand: "carry", handItem: CUP, gesture: "sml" }),
					sit(2, 8, { wave: true, gesture: "sml", headTurn: 1 }),
					blink("sit", 2, { hand: "carry", handItem: CUP }),
					sit(2, 9, { hand: "carry", handItem: CUP }),
				],
			},
			{
				name: "Blue top", mode: "figure", value: FIGURES.blueTop, tile: [3, 0],
				clips: [
					sit(6, 8, { hand: "carry", handItem: PINK_DRINK, gesture: "spk" }),
					sit(6, 6, { hand: "carry", handItem: PINK_DRINK, gesture: "sml" }),
					sit(6, 8, { hand: "drink", handItem: PINK_DRINK }),
					sit(6, 8, { hand: "carry", handItem: PINK_DRINK, gesture: "spk" }),
					sit(6, 8, { wave: true, gesture: "sml", headTurn: -1 }),
					blink("sit", 6, { hand: "carry", handItem: PINK_DRINK }),
					sit(6, 9, { hand: "carry", handItem: PINK_DRINK }),
				],
			},
			{
				name: "White shirt", mode: "figure", value: FIGURES.whiteShirt, tile: [-1, 2],
				clips: [
					walk(2, 24, { hand: "carry", handItem: CUP }),
					walk(6, 24, { wave: true, gesture: "sml", headTurn: 1 }),
				],
			},
		],
	},
	"referee": {
		label: "Referee stops a fight",
		note: "Two players argue. A referee walks up, gives each one a card, they make up and wave, and the referee walks back.",
		actors: [
			{
				name: "Player 1", mode: "figure", value: FIGURES.redShirt, tile: [-1, 1],
				clips: [
					stand(1, 6, { gesture: "agr" }),
					stand(1, 6, { gesture: "spk" }),
					stand(1, 8, { gesture: "sad", headTurn: 1 }),
					stand(1, 8, { gesture: "srp", headTurn: 1 }),
					stand(1, 8, { wave: true, gesture: "sml" }),
					blink("stand", 1),
					stand(1, 11),
				],
			},
			{
				name: "Player 2", mode: "figure", value: FIGURES.blondHair, tile: [1, -1],
				clips: [
					stand(5, 6, { gesture: "spk" }),
					stand(5, 6, { gesture: "agr" }),
					stand(5, 8, { gesture: "srp", headTurn: -1 }),
					stand(5, 8, { gesture: "sad", headTurn: -1 }),
					stand(5, 8, { wave: true, gesture: "sml" }),
					stand(5, 1), blink("stand", 5),
					stand(5, 10),
				],
			},
			{
				name: "Referee", mode: "figure", value: FIGURES.whiteShirt, tile: [4, 4],
				clips: [
					stand(7, 4),
					walk(7, 8),
					stand(7, 8, { sign: 17, gesture: "agr", headTurn: -1 }),
					stand(7, 8, { sign: 16, gesture: "agr", headTurn: 1 }),
					stand(7, 8, { gesture: "sml" }),
					blink("stand", 7),
					stand(3, 3),
					walk(3, 8),
				],
			},
		],
	},
	"talent-show": {
		label: "Talent show judges",
		note: "A performer spins and waves. Three judges show their scores one by one (8, 9, 10), then everybody waves.",
		actors: [
			{
				name: "Judge 1", mode: "figure", value: FIGURES.orangeTop, tile: [-1, 1],
				clips: [
					stand(3, 8), blink("stand", 3), stand(3, 7, { gesture: "sml" }),
					stand(3, 24, { sign: 8 }),
					stand(3, 8, { wave: true, gesture: "sml" }),
				],
			},
			{
				name: "Judge 2", mode: "figure", value: FIGURES.witchHat, tile: [0, 0],
				clips: [
					stand(3, 5), blink("stand", 3), stand(3, 10, { gesture: "sml" }),
					stand(3, 8, { gesture: "srp" }),
					stand(3, 16, { sign: 9, gesture: "sml" }),
					stand(3, 8, { wave: true, gesture: "sml" }),
				],
			},
			{
				name: "Judge 3", mode: "figure", value: FIGURES.blueTop, tile: [1, -1],
				clips: [
					stand(3, 12, { gesture: "sml" }), blink("stand", 3), stand(3, 3),
					stand(3, 8, { gesture: "agr" }),
					stand(3, 8, { gesture: "srp" }),
					stand(3, 8, { sign: 10, gesture: "sml" }),
					stand(3, 8, { wave: true, gesture: "sml" }),
				],
			},
			{
				name: "Performer", mode: "figure", value: FIGURES.redShirt, tile: [3, 3],
				clips: [
					...[7, 0, 1, 2, 3, 4, 5, 6].map((d) => stand(d, 2, { wave: true, gesture: "sml" })),
					stand(7, 8, { gesture: "srp" }),
					stand(7, 8, { gesture: "srp" }),
					stand(7, 8, { wave: true, gesture: "sml" }),
					stand(7, 8, { wave: true, gesture: "sml" }),
				],
			},
		],
	},
	"friends-walk": {
		label: "Friends walk together",
		note: "Three friends walk a loop one behind the other. The first one talks, the second carries a cup, the last holds a heart sign.",
		actors: [
			{ name: "Talker", mode: "figure", value: FIGURES.blondHair, ...loopPath(SQUARE, 16, [0, 0], { gesture: "spk" }) },
			{ name: "Cup", mode: "figure", value: FIGURES.orangeTop, ...loopPath(SQUARE, 8, [0, 0], { hand: "carry", handItem: CUP, gesture: "sml" }) },
			{ name: "Heart sign", mode: "figure", value: FIGURES.redShirt, ...loopPath(SQUARE, 0, [0, 0], { sign: 11, gesture: "sml" }) },
		],
	},
};
