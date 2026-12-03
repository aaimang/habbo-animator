/**
 * Example group scenes for the Group scene page.
 *
 * Tiles: x grows down-right (direction 2), y grows down-left (direction 4).
 * Scenes are 48 to 80 frames at 8 fps. In most scenes every actor ends
 * where it starts, so the GIF loops with no jump. Some scenes tell a story
 * that ends in another place (Welcome party, Farewell, Running race,
 * Football tackle, the agency scenes, Wedding, Musical chairs, Café queue,
 * Dance-off), and the GIF starts again.
 * A scene can set its own background (bg) and floor ("tiles" or "" for no
 * floor). Choosing that scene sets them; other scenes keep the page settings.
 * Needs lib/clip-helpers.js first.
 */

/** Figure codes checked in the imager. Names say how the avatar looks. */
const FIGURES = {
	redShirt: "hr-893-61.hd-180-1.ch-215-96.lg-280-93.sh-290-101",
	orangeTop: "hr-515-33.hd-600-1.ch-635-70.lg-716-66-62.sh-735-68",
	witchHat: "hr-802-40.hd-180-1.ch-3030-1408.lg-3023-64.sh-4159-64-1408.ha-3843-1408-64.ea-3484.cc-4184-64-1408.cp-3284-64",
	whiteShirt: "hr-893-45.hd-180-3.ch-215-62.lg-280-110.sh-290-62",
	blueTop: "hr-515-45.hd-600-3.ch-635-82.lg-716-110-62.sh-735-62",
	blondHair: "hr-893-31.hd-180-8.ch-215-73.lg-280-82.sh-290-91",
	blueCap: "hr-893-61.hd-180-1.ch-215-82.lg-280-82.sh-290-110.ha-1013-82",
	blueCapWoman: "hr-515-33.hd-600-1.ch-635-82.lg-716-110-62.sh-735-110.ha-1013-82",
	greyBeanie: "hr-893-31.hd-180-1.ch-215-110.lg-280-110.sh-290-110.ha-1013-92",
	greySkin: "hr-893-1408.hd-180-1408.ch-215-73.lg-280-110.sh-290-110",
	whiteCoat: "hr-893-31.hd-180-1.ch-215-92.lg-280-92.sh-290-92",
	whiteTeeBlackPants: "hr-802-40.hd-180-3.ch-215-1408.lg-280-110.sh-290-110",
	redDress: "hr-515-61.hd-600-1.ch-635-73.lg-716-73-62.sh-735-73",
	/* Winter hats: ha-3461 Santa hat, ha-5677 bobble beanie, ha-4039 bear-ear beanie, ha-6225 penguin hat. */
	santaHat: "hr-893-61.hd-180-1.ch-215-96.lg-280-93.sh-290-101.ha-3461",
	bobbleBeanie: "hr-893-31.hd-180-1.ch-215-110.lg-280-110.sh-290-110.ha-5677-1338",
	bearBeanie: "hr-515-33.hd-600-1.ch-635-82.lg-716-110-62.sh-735-110.ha-4039-71-71",
	penguinHatDress: "hr-515-61.hd-600-1.ch-635-73.lg-716-73-62.sh-735-73.ha-6225-96-92",
	blondBobble: "hr-893-31.hd-180-8.ch-215-73.lg-280-82.sh-290-91.ha-5677-1338",
	penguinHatWhite: "hr-802-40.hd-180-3.ch-215-62.lg-280-110.sh-290-62.ha-6225-96-92",
};

/** Habbo hand item IDs used by the scenes (names from lib/hand-items.js). */
const ITEM = {
	bagOfCoins: 59,
	torch: 1031, // Habbo-lympix Torch
	trophy: 74, // Toasting Goblet
	phone: 1096, // Mobile phone
	severedHand: 1039,
	rose: 1000,
	orangeBalloon: 1054,
	cake: 96, // Cake Slice
	present: 1026,
	syringe: 1014,
	clipboard: 1011,
	stick: 1038,
	rodFish: 1090, // Fishing pole - caught fish
	rodBoot: 1091, // Fishing pole - caught boot
	dumbbell: 108,
	energyDrink: 102,
	football: 1101,
	notebook: 1087, // Note Book
	pinkBalloon: 1057,
	hotChocolate: 15,
	luxuryCocoa: 149, // Luxury Hot Chocolate
	carrot: 3,
	camera: 20,
	gingerbread: 84, // Ginger Bread Man
	marshmallow: 165, // Marshmallow on a Stick
	candle: 1027,
};

/** Hold or drink a hand item, as clip options. */
const carry = (id, o = {}) => ({ hand: "carry", handItem: id, ...o });
const sip = (id, o = {}) => ({ hand: "drink", handItem: id, ...o });
/** Slide on the belly, fast like a sled: the Lay pose moving at 2 frames per tile. */
const slide = (body, frames, o = {}) => newClip({ pose: "lay", move: true, body, frames, tileFrames: 2, ...o });

/** A run around a 6 x 6 tile square: 12 frames per side at 2 frames per tile. */
const RUN_SQUARE = [[2, 12], [4, 12], [6, 12], [0, 12]];

/** One dumbbell curl: arm down for 4 frames, then up for 4 frames. */
const curl = (body, o = {}) => [
	stand(body, 4, { hand: "carry", handItem: ITEM.dumbbell, ...o }),
	stand(body, 4, { hand: "drink", handItem: ITEM.dumbbell, ...o }),
];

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
	const tileFrames = o.tileFrames ?? 4;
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
	"welcome-party": {
		label: "Welcome party",
		note: "A guest walks in. The host says welcome and waves, friends cheer with a heart sign and a balloon, and the host gives the guest a drink. The GIF starts again from the arrival.",
		actors: [
			{
				name: "Host", mode: "figure", value: FIGURES.whiteTeeBlackPants, tile: [1, 1],
				clips: [
					stand(2, 6, { gesture: "sml" }), blink("stand", 2), stand(2, 5, { gesture: "sml" }),
					stand(2, 2),
					stand(2, 10, { wave: true, gesture: "spk" }),
					stand(2, 2, { hand: "carry", handItem: COLA, gesture: "sml" }),
					stand(2, 10, { gesture: "sml" }),
					blink("stand", 2),
					stand(2, 11, { wave: true, gesture: "sml" }),
				],
			},
			{
				name: "Guest", mode: "figure", value: FIGURES.redDress, tile: [6, 1],
				clips: [
					walk(6, 12, { gesture: "sml" }),
					stand(6, 2, { gesture: "sml" }),
					stand(6, 10, { wave: true, gesture: "sml" }),
					stand(6, 2, { gesture: "srp" }),
					stand(6, 10, { hand: "carry", handItem: COLA, gesture: "sml" }),
					stand(6, 6, { hand: "drink", handItem: COLA }),
					stand(6, 6, { hand: "carry", handItem: COLA, gesture: "spk" }),
				],
			},
			{
				// Body 2, not 1: in direction 1 a sign shows only its edge.
				name: "Heart friend", mode: "figure", value: FIGURES.blueTop, tile: [0, 2],
				clips: [
					stand(2, 14, { gesture: "sml" }),
					stand(2, 10, { sign: 11, gesture: "sml" }),
					stand(2, 10, { wave: true, gesture: "sml" }),
					blink("stand", 2),
					stand(2, 13, { gesture: "sml" }),
				],
			},
			{
				name: "Balloon friend", mode: "figure", value: FIGURES.blondHair, tile: [4, -1],
				clips: [
					stand(4, 14, { hand: "carry", handItem: ITEM.orangeBalloon }),
					stand(4, 12, { hand: "carry", handItem: ITEM.orangeBalloon, gesture: "spk" }),
					stand(4, 10, { sign: 15, gesture: "sml" }),
					blink("stand", 4),
					stand(4, 11, { hand: "carry", handItem: ITEM.orangeBalloon, gesture: "sml" }),
				],
			},
		],
	},
	"farewell": {
		label: "Farewell",
		note: "One friend says it is time to go. Everyone waves goodbye with sad faces, the friend walks away waving, and the others show a heart. The GIF starts again from the goodbye.",
		actors: [
			{
				name: "Leaving friend", mode: "figure", value: FIGURES.blondHair, tile: [2, 1],
				clips: [
					stand(6, 6, { gesture: "sad" }),
					stand(6, 8, { gesture: "spk" }),
					stand(6, 8, { wave: true, gesture: "sad" }),
					stand(2, 2, { gesture: "sad" }),
					walk(2, 12, { wave: true, headTurn: 1, gesture: "sad" }),
					stand(3, 6, { wave: true, gesture: "sml" }),
					stand(3, 6, { gesture: "sml" }),
				],
			},
			{
				name: "Friend 1", mode: "figure", value: FIGURES.orangeTop, tile: [0, 1],
				clips: [
					stand(2, 6, { gesture: "sad" }),
					stand(2, 8, { gesture: "sad" }),
					stand(2, 8, { wave: true, gesture: "sad" }),
					stand(2, 14, { wave: true, gesture: "sad" }),
					stand(2, 6, { sign: 11, gesture: "sml" }),
					blink("stand", 2),
					stand(2, 5, { gesture: "sml" }),
				],
			},
			{
				name: "Friend 2", mode: "figure", value: FIGURES.redShirt, tile: [1, 3],
				clips: [
					stand(0, 6, { gesture: "sml" }),
					stand(0, 8, { gesture: "srp" }),
					stand(0, 8, { gesture: "sad" }),
					stand(0, 14, { wave: true, gesture: "sad" }),
					stand(0, 6, { sign: 15, gesture: "sml" }),
					stand(0, 6, { gesture: "sad" }),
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

	"police-chase": {
		label: "Police chase a thief",
		note: "A thief runs off with a bag of coins. Two police officers run after: one with a torch, one shouting with a ! sign.",
		actors: [
			{ name: "Thief", mode: "figure", value: FIGURES.greyBeanie, ...loopPath(RUN_SQUARE, 12, [0, 0], { tileFrames: 2, hand: "carry", handItem: ITEM.bagOfCoins, gesture: "srp" }) },
			{ name: "Police 1", mode: "figure", value: FIGURES.blueCap, ...loopPath(RUN_SQUARE, 6, [0, 0], { tileFrames: 2, hand: "carry", handItem: ITEM.torch, gesture: "agr" }) },
			{ name: "Police 2", mode: "figure", value: FIGURES.blueCapWoman, ...loopPath(RUN_SQUARE, 0, [0, 0], { tileFrames: 2, sign: 13, gesture: "spk" }) },
		],
	},
	"award-show": {
		label: "Award show",
		note: "The host calls the winner, who walks up and gets the trophy, waves to the crowd and makes a speech. The crowd waves and shows hearts.",
		actors: [
			{
				name: "Host", mode: "figure", value: FIGURES.whiteTeeBlackPants, tile: [0, 0],
				clips: [
					stand(3, 8, { hand: "carry", handItem: ITEM.trophy, gesture: "spk" }),
					stand(3, 6, { hand: "carry", handItem: ITEM.trophy, gesture: "sml" }),
					stand(3, 2, { gesture: "sml" }),
					stand(3, 12, { wave: true, gesture: "sml" }),
					blink("stand", 3),
					stand(3, 11, { gesture: "spk" }),
					stand(3, 8, { gesture: "sml" }),
				],
			},
			{
				name: "Winner", mode: "figure", value: FIGURES.redDress, tile: [4, 2],
				clips: [
					walk(7, 8, { gesture: "sml" }),
					stand(6, 6, { gesture: "srp" }),
					stand(6, 2, { gesture: "sml" }),
					stand(3, 12, { hand: "carry", handItem: ITEM.trophy, wave: true, gesture: "sml" }),
					stand(3, 8, { hand: "carry", handItem: ITEM.trophy, gesture: "spk" }),
					stand(3, 4, { hand: "carry", handItem: ITEM.trophy, gesture: "sml" }),
					walk(3, 8, { hand: "carry", handItem: ITEM.trophy, gesture: "sml" }),
				],
			},
			{
				name: "Crowd 1", mode: "figure", value: FIGURES.orangeTop, tile: [3, 5],
				clips: [
					stand(7, 16, { gesture: "sml" }),
					stand(7, 12, { wave: true, gesture: "sml" }),
					stand(7, 8, { sign: 11, gesture: "sml" }),
					blink("stand", 7),
					stand(7, 11, { gesture: "sml" }),
				],
			},
			{
				name: "Crowd 2", mode: "figure", value: FIGURES.whiteShirt, tile: [6, 3],
				clips: [
					stand(7, 14), blink("stand", 7), stand(7, 1, { gesture: "srp" }),
					stand(7, 12, { wave: true, gesture: "sml" }),
					stand(7, 12, { sign: 15, gesture: "sml" }),
					stand(7, 8, { gesture: "sml" }),
				],
			},
		],
	},
	"zombie": {
		label: "Zombie wakes up",
		note: "A zombie lies dead, twitches, rolls on the floor, sits up and stands. Someone on the phone sees it, runs away and creeps back.",
		actors: [
			{
				name: "Zombie", mode: "figure", value: FIGURES.greySkin, tile: [1, 2],
				clips: [
					lie(2, 10, { gesture: "eyb" }),
					lie(2, 1, { gesture: "sad" }),
					lie(2, 1, { gesture: "eyb" }),
					lie(2, 2, { gesture: "srp" }),
					...roll(2, 8),
					sit(2, 4, { gesture: "sad" }),
					stand(2, 2, { gesture: "agr" }),
					walk(6, 16, { tileFrames: 8, gesture: "agr", hand: "carry", handItem: ITEM.severedHand }),
					stand(6, 4, { gesture: "agr", hand: "carry", handItem: ITEM.severedHand }),
				],
			},
			{
				name: "Person on the phone", mode: "figure", value: FIGURES.whiteShirt, tile: [5, 1],
				clips: [
					stand(5, 20, { hand: "carry", handItem: ITEM.phone, gesture: "spk" }),
					stand(5, 8, { gesture: "srp" }),
					run(2, 6, { gesture: "srp" }),
					stand(6, 2, { gesture: "srp" }),
					walk(6, 12, { gesture: "sad" }),
				],
			},
		],
	},
	"train": {
		label: "Train ride",
		note: "Five friends walk a loop one behind the other like a train. The driver talks and carries a lamp, two wave, the last one holds a heart sign.",
		actors: [
			{ name: "Driver", mode: "figure", value: FIGURES.blueCap, ...loopPath(SQUARE, 24, [0, 0], { hand: "carry", handItem: ITEM.torch, gesture: "spk" }) },
			{ name: "Car 2", mode: "figure", value: FIGURES.orangeTop, ...loopPath(SQUARE, 18, [0, 0], { wave: true, gesture: "sml" }) },
			{ name: "Car 3", mode: "figure", value: FIGURES.whiteShirt, ...loopPath(SQUARE, 12, [0, 0], { gesture: "sml" }) },
			{ name: "Car 4", mode: "figure", value: FIGURES.blueTop, ...loopPath(SQUARE, 6, [0, 0], { wave: true, gesture: "sml" }) },
			{ name: "Last car", mode: "figure", value: FIGURES.redShirt, ...loopPath(SQUARE, 0, [0, 0], { sign: 11, gesture: "sml" }) },
		],
	},
	"fishing": {
		label: "Fishing trip",
		note: "Two friends sit and fish. One catches a fish and shows it off. The other catches an old boot and gets angry.",
		actors: [
			{
				name: "Lucky", mode: "figure", value: FIGURES.blondHair, tile: [0, 0],
				clips: [
					sit(4, 10, { hand: "carry", handItem: ITEM.stick }),
					blink("sit", 4, { hand: "carry", handItem: ITEM.stick }),
					sit(4, 5, { hand: "carry", handItem: ITEM.stick }),
					sit(4, 2, { hand: "carry", handItem: ITEM.stick, gesture: "srp" }),
					sit(4, 12, { hand: "carry", handItem: ITEM.rodFish, gesture: "sml" }),
					sit(4, 8, { hand: "carry", handItem: ITEM.rodFish, gesture: "spk", headTurn: -1 }),
					sit(4, 10, { hand: "carry", handItem: ITEM.stick }),
				],
			},
			{
				name: "Unlucky", mode: "figure", value: FIGURES.whiteShirt, tile: [2, 0],
				clips: [
					sit(4, 12, { hand: "carry", handItem: ITEM.stick }),
					blink("sit", 4, { hand: "carry", handItem: ITEM.stick }),
					sit(4, 9, { hand: "carry", handItem: ITEM.stick }),
					sit(4, 2, { hand: "carry", handItem: ITEM.stick, gesture: "srp" }),
					sit(4, 8, { hand: "carry", handItem: ITEM.rodBoot, gesture: "sad" }),
					sit(4, 8, { hand: "carry", handItem: ITEM.rodBoot, gesture: "agr", headTurn: 1 }),
					sit(4, 8, { hand: "carry", handItem: ITEM.stick, gesture: "sad" }),
				],
			},
		],
	},
	"birthday": {
		label: "Birthday surprise",
		note: "The birthday girl walks in, friends jump out with a balloon, a heart sign and a cake, sing, give her the cake, and she eats it.",
		actors: [
			{
				name: "Birthday girl", mode: "figure", value: FIGURES.redDress, tile: [0, 1],
				clips: [
					walk(2, 8), stand(2, 2),
					stand(3, 8, { gesture: "srp" }),
					stand(3, 10, { wave: true, gesture: "sml" }),
					stand(3, 8, { hand: "drink", handItem: ITEM.cake, gesture: "sml" }),
					blink("stand", 3, { hand: "carry", handItem: ITEM.cake }),
					stand(6, 3, { hand: "carry", handItem: ITEM.cake, gesture: "sml" }),
					walk(6, 8, { hand: "carry", handItem: ITEM.cake, gesture: "sml" }),
				],
			},
			{
				name: "Balloon friend", mode: "figure", value: FIGURES.blondHair, tile: [4, 0],
				clips: [
					stand(5, 10, { hand: "carry", handItem: ITEM.orangeBalloon }),
					stand(5, 8, { hand: "carry", handItem: ITEM.orangeBalloon, wave: true, gesture: "sml" }),
					stand(5, 10, { hand: "carry", handItem: ITEM.orangeBalloon, gesture: "spk" }),
					stand(5, 8, { hand: "carry", handItem: ITEM.orangeBalloon, gesture: "sml" }),
					blink("stand", 5, { hand: "carry", handItem: ITEM.orangeBalloon }),
					stand(5, 11, { hand: "carry", handItem: ITEM.orangeBalloon, gesture: "sml" }),
				],
			},
			{
				name: "Heart friend", mode: "figure", value: FIGURES.blueTop, tile: [1, 3],
				clips: [
					stand(0, 10, { gesture: "sml" }),
					stand(0, 18, { sign: 11, gesture: "sml" }),
					stand(0, 8, { wave: true, gesture: "spk" }),
					stand(0, 12, { hand: "carry", handItem: ITEM.present, gesture: "sml" }),
				],
			},
			{
				name: "Cake friend", mode: "figure", value: FIGURES.whiteShirt, tile: [5, 2],
				clips: [
					stand(6, 10, { hand: "carry", handItem: ITEM.cake }),
					stand(6, 8, { hand: "carry", handItem: ITEM.cake, gesture: "sml" }),
					stand(6, 10, { hand: "carry", handItem: ITEM.cake, gesture: "spk" }),
					stand(6, 8, { wave: true, gesture: "sml" }),
					blink("stand", 6),
					stand(6, 11, { gesture: "sml" }),
				],
			},
		],
	},
	"doctor": {
		label: "Doctor's visit",
		note: "A sick patient lies in bed. The doctor walks in with a syringe while the nurse reads the clipboard. After the shot the patient sits up, waves, then sleeps.",
		actors: [
			{
				name: "Patient", mode: "figure", value: FIGURES.redShirt, tile: [2, 1],
				clips: [
					lie(2, 12, { gesture: "sad" }),
					lie(2, 1, { gesture: "eyb" }),
					lie(2, 7, { gesture: "sad" }),
					lie(2, 2, { gesture: "srp" }),
					sit(2, 6, { gesture: "sml" }),
					stand(2, 8, { wave: true, gesture: "sml" }),
					stand(2, 4, { gesture: "sml" }),
					lie(2, 8, { gesture: "eyb" }),
				],
			},
			{
				name: "Doctor", mode: "figure", value: FIGURES.whiteCoat, tile: [5, 1],
				clips: [
					stand(6, 4),
					walk(6, 8, { hand: "carry", handItem: ITEM.syringe }),
					stand(6, 8, { hand: "carry", handItem: ITEM.syringe, gesture: "spk" }),
					stand(6, 2, { hand: "drink", handItem: ITEM.syringe, gesture: "agr" }),
					stand(6, 6, { gesture: "sml" }),
					stand(6, 8, { wave: true, gesture: "sml" }),
					stand(2, 2),
					walk(2, 8),
					stand(6, 2),
				],
			},
			{
				name: "Nurse", mode: "figure", value: FIGURES.blueTop, tile: [2, -1],
				clips: [
					stand(4, 12, { hand: "carry", handItem: ITEM.clipboard }),
					stand(4, 8, { hand: "carry", handItem: ITEM.clipboard, gesture: "spk" }),
					blink("stand", 4, { hand: "carry", handItem: ITEM.clipboard }),
					stand(4, 8, { hand: "carry", handItem: ITEM.clipboard, gesture: "sml" }),
					stand(4, 8, { wave: true, gesture: "sml" }),
					stand(4, 11, { hand: "carry", handItem: ITEM.clipboard }),
				],
			},
		],
	},
	"rose": {
		label: "A rose for you",
		note: "One avatar walks up with a rose and gives it away. The other one is surprised, waves, smells the rose and smiles.",
		actors: [
			{
				name: "Giver", mode: "figure", value: FIGURES.redShirt, tile: [0, 0],
				clips: [
					walk(2, 8, { hand: "carry", handItem: ITEM.rose, gesture: "sml" }),
					stand(2, 2, { hand: "carry", handItem: ITEM.rose, gesture: "sml" }),
					stand(2, 6, { hand: "carry", handItem: ITEM.rose, gesture: "spk" }),
					stand(2, 2, { gesture: "sml" }),
					stand(2, 14, { sign: 11, gesture: "sml" }),
					blink("stand", 2),
					stand(2, 5, { gesture: "sml" }),
					stand(6, 2),
					walk(6, 8, { gesture: "sml" }),
				],
			},
			{
				name: "Receiver", mode: "figure", value: FIGURES.blueTop, tile: [4, 0],
				clips: [
					stand(6, 8, { gesture: "sml" }),
					blink("stand", 6),
					stand(6, 7, { gesture: "srp" }),
					stand(6, 10, { hand: "carry", handItem: ITEM.rose, gesture: "sml" }),
					stand(6, 8, { hand: "carry", handItem: ITEM.rose, wave: true, gesture: "sml" }),
					stand(6, 6, { hand: "drink", handItem: ITEM.rose, gesture: "eyb" }),
					stand(6, 8, { hand: "carry", handItem: ITEM.rose, gesture: "sml" }),
				],
			},
		],
	},
	"gym": {
		label: "Gym workout",
		note: "Two avatars do dumbbell curls while the coach counts with number signs. One finishes with an energy drink, the other one falls over.",
		actors: [
			{
				name: "Strong one", mode: "figure", value: FIGURES.blondHair, tile: [1, 0],
				clips: [
					...curl(3, { gesture: "agr" }), ...curl(3, { gesture: "agr" }), ...curl(3, { gesture: "agr" }),
					...curl(3, { gesture: "agr" }), ...curl(3, { gesture: "sml" }),
					stand(3, 8, { hand: "drink", handItem: ITEM.energyDrink, gesture: "sml" }),
				],
			},
			{
				name: "Tired one", mode: "figure", value: FIGURES.whiteShirt, tile: [3, 0],
				clips: [
					stand(3, 2, { hand: "carry", handItem: ITEM.dumbbell }),
					...curl(3, { gesture: "agr" }), ...curl(3, { gesture: "agr" }), ...curl(3, { gesture: "agr" }),
					...curl(3, { gesture: "sad" }), ...curl(3, { gesture: "sad" }),
					lie(3, 6, { gesture: "eyb" }),
				],
			},
			{
				name: "Coach", mode: "figure", value: FIGURES.orangeTop, tile: [5, 0],
				clips: [
					// Body 4 shows the sign face on. Direction 5 shows only its edge.
					...[1, 2, 3, 4, 5].map((n) => stand(4, 8, { sign: n, gesture: "spk", headTurn: 1 })),
					stand(4, 8, { sign: 15, gesture: "sml", headTurn: 1 }),
				],
			},
		],
	},
	"race": {
		label: "Running race",
		note: "The starter counts 3, 2, 1 and shouts. Three runners race to the finish. The judge shows 1 for the winner and gives the trophy. The time keeper checks the phone and shows the time (9). The last runner sits down, tired.",
		actors: [
			{
				name: "Starter", mode: "figure", value: FIGURES.whiteShirt, tile: [0, -1],
				clips: [
					stand(4, 4, { sign: 3, gesture: "spk" }),
					stand(4, 4, { sign: 2, gesture: "spk" }),
					stand(4, 4, { sign: 1, gesture: "spk" }),
					stand(4, 4, { sign: 13, gesture: "agr" }),
					stand(2, 20, { gesture: "sml" }),
					blink("stand", 2),
					stand(2, 19, { gesture: "sml" }),
				],
			},
			{
				name: "Winner", mode: "figure", value: FIGURES.redShirt, tile: [0, 0],
				clips: [
					stand(2, 12, { gesture: "agr" }),
					run(2, 12, { gesture: "agr" }),
					stand(2, 4, { gesture: "sml" }),
					stand(3, 8, { wave: true, gesture: "sml" }),
					stand(3, 10, { hand: "carry", handItem: ITEM.trophy, wave: true, gesture: "sml" }),
					stand(3, 10, { hand: "carry", handItem: ITEM.trophy, gesture: "spk" }),
				],
			},
			{
				name: "Runner 2", mode: "figure", value: FIGURES.orangeTop, tile: [0, 2],
				clips: [
					stand(2, 12, { gesture: "agr" }),
					run(2, 18, { tileFrames: 3, gesture: "agr" }),
					stand(2, 6, { gesture: "sad" }),
					stand(3, 10, { wave: true, gesture: "sml" }),
					blink("stand", 3),
					stand(3, 9, { gesture: "sml" }),
				],
			},
			{
				name: "Runner 3", mode: "figure", value: FIGURES.blueTop, tile: [0, 4],
				clips: [
					stand(2, 12, { gesture: "agr" }),
					walk(2, 24, { gesture: "sad" }),
					sit(2, 10, { gesture: "sad" }),
					blink("sit", 2),
					sit(2, 9, { gesture: "sad" }),
				],
			},
			{
				name: "Judge", mode: "figure", value: FIGURES.whiteTeeBlackPants, tile: [7, -1],
				clips: [
					stand(4, 12, { hand: "carry", handItem: ITEM.trophy, headTurn: 1 }),
					blink("stand", 4, { hand: "carry", handItem: ITEM.trophy, headTurn: 1 }),
					stand(4, 11, { hand: "carry", handItem: ITEM.trophy, gesture: "srp", headTurn: 1 }),
					stand(4, 4, { sign: 1, gesture: "spk" }),
					stand(4, 8, { hand: "carry", handItem: ITEM.trophy, gesture: "spk", headTurn: 1 }),
					stand(4, 10, { wave: true, gesture: "sml" }),
					stand(4, 10, { gesture: "sml" }),
				],
			},
			{
				// The phone stands in for a stopwatch: Habbo has no stopwatch hand item.
				name: "Time keeper", mode: "figure", value: FIGURES.blueCapWoman, tile: [9, 3],
				clips: [
					stand(4, 22, { hand: "carry", handItem: ITEM.phone }),
					stand(4, 2, { hand: "carry", handItem: ITEM.phone, gesture: "srp" }),
					stand(4, 6, { hand: "carry", handItem: ITEM.phone, gesture: "spk" }),
					stand(4, 16, { sign: 9, gesture: "sml" }),
					stand(4, 10, { hand: "carry", handItem: ITEM.phone, gesture: "sml" }),
				],
			},
		],
	},
	"football-tackle": {
		label: "Football tackle",
		note: "A player runs with the football. A defender runs in, slides on the grass and takes the ball. The player falls and gets angry. The referee blows the whistle (!) and shows a yellow card.",
		actors: [
			{
				name: "Attacker", mode: "figure", value: FIGURES.redShirt, tile: [0, 1],
				clips: [
					run(2, 8, { hand: "carry", handItem: ITEM.football, gesture: "sml" }),
					stand(2, 4, { hand: "carry", handItem: ITEM.football, gesture: "srp" }),
					lie(2, 12, { gesture: "sad" }),
					sit(2, 6, { gesture: "sad" }),
					stand(2, 10, { gesture: "agr" }),
					stand(2, 8, { gesture: "spk" }),
				],
			},
			{
				name: "Defender", mode: "figure", value: FIGURES.whiteShirt, tile: [8, 1],
				clips: [
					stand(6, 4, { gesture: "agr" }),
					run(6, 4, { gesture: "agr" }),
					// The slide: a Lay clip that moves, with the same face each frame.
					...roll(6, 4, ["agr"]),
					lie(6, 2, { gesture: "sml" }),
					stand(2, 2, { hand: "carry", handItem: ITEM.football, gesture: "sml" }),
					run(2, 8, { hand: "carry", handItem: ITEM.football, gesture: "sml" }),
					// Direction 5 looks back at the play and still shows the face.
					stand(5, 8, { hand: "carry", handItem: ITEM.football, gesture: "sml" }),
					stand(5, 8, { hand: "carry", handItem: ITEM.football, gesture: "srp" }),
					stand(5, 8, { hand: "carry", handItem: ITEM.football, gesture: "sad" }),
				],
			},
			{
				name: "Referee", mode: "figure", value: FIGURES.whiteTeeBlackPants, tile: [5, -1],
				clips: [
					stand(4, 10),
					blink("stand", 4),
					stand(4, 9, { gesture: "srp" }),
					stand(4, 4, { sign: 13, gesture: "agr" }),
					stand(4, 16, { sign: 17, gesture: "agr" }),
					stand(4, 8, { gesture: "spk" }),
				],
			},
		],
	},
	"agency-security": {
		label: "Agency: security",
		note: "Two security guards watch the agency door. The first visitor stops and gives a name, the guard checks the list, and the visitor walks in. The second visitor gets a red card and walks away sad.",
		actors: [
			{
				name: "Guard (list)", mode: "figure", value: FIGURES.blueCapWoman, tile: [5, -1],
				clips: [
					stand(4, 12, { headTurn: 1 }),
					stand(4, 4, { sign: 13, gesture: "agr" }),
					stand(4, 12, { hand: "carry", handItem: ITEM.clipboard, gesture: "spk", headTurn: 1 }),
					stand(4, 4, { gesture: "sml", headTurn: 1 }),
					stand(4, 16, { hand: "carry", handItem: ITEM.clipboard, headTurn: 1 }),
					stand(4, 6, { hand: "carry", handItem: ITEM.clipboard, gesture: "agr", headTurn: 1 }),
					stand(4, 10, { hand: "carry", handItem: ITEM.clipboard, headTurn: 1 }),
				],
			},
			{
				name: "Guard (door)", mode: "figure", value: FIGURES.blueCap, tile: [5, 1],
				clips: [
					stand(3, 16),
					blink("stand", 3),
					stand(3, 15),
					stand(3, 12, { wave: true, gesture: "sml" }),
					stand(3, 4),
					stand(3, 10, { sign: 16, gesture: "agr" }),
					stand(3, 6, { gesture: "spk" }),
				],
			},
			{
				name: "Visitor (on the list)", mode: "figure", value: FIGURES.redDress, tile: [0, 0],
				clips: [
					walk(2, 8, { gesture: "sml" }),
					stand(2, 8),
					stand(2, 12, { gesture: "spk" }),
					stand(2, 4, { gesture: "sml" }),
					walk(2, 16, { wave: true, gesture: "sml" }),
					stand(3, 16, { gesture: "sml" }),
				],
			},
			{
				name: "Visitor (not on the list)", mode: "figure", value: FIGURES.blondHair, tile: [-2, 0],
				clips: [
					stand(2, 16, { gesture: "sml" }),
					blink("stand", 2),
					stand(2, 15, { gesture: "sml" }),
					walk(2, 16),
					stand(2, 4, { gesture: "srp" }),
					stand(6, 2, { gesture: "sad" }),
					walk(6, 10, { gesture: "sad" }),
				],
			},
		],
	},
	"agency-training": {
		label: "Agency: training",
		note: "A trainer drills three recruits. On each ! sign they turn around, turn back, sit down and stand up, then salute with a wave. One recruit is always a little late.",
		actors: [
			{
				name: "Trainer", mode: "figure", value: FIGURES.whiteTeeBlackPants, tile: [0, 1],
				clips: [
					stand(2, 8, { gesture: "spk" }),
					stand(2, 8, { sign: 13, gesture: "agr" }),
					stand(2, 8, { gesture: "sml" }),
					stand(2, 8, { sign: 13, gesture: "agr" }),
					stand(2, 8, { sign: 13, gesture: "agr" }),
					stand(2, 8, { gesture: "srp" }),
					stand(2, 8, { sign: 13, gesture: "spk" }),
					stand(2, 8, { wave: true, gesture: "sml" }),
				],
			},
			...[[3, -1, "Recruit 1", FIGURES.redShirt], [3, 1, "Recruit 2", FIGURES.blueTop]].map(([x, y, name, value]) => ({
				name, mode: "figure", value, tile: [x, y],
				clips: [
					stand(6, 16),
					stand(2, 16, { gesture: "sml" }),
					stand(6, 8),
					sit(6, 12),
					stand(6, 4),
					stand(6, 8, { wave: true }),
				],
			})),
			{
				name: "Late recruit", mode: "figure", value: FIGURES.orangeTop, tile: [3, 3],
				clips: [
					stand(6, 19),
					stand(2, 13, { gesture: "srp" }),
					stand(6, 11, { gesture: "sad" }),
					sit(6, 13, { gesture: "sad" }),
					stand(6, 4),
					blink("stand", 6),
					stand(6, 3, { wave: true, gesture: "srp" }),
				],
			},
		],
	},
	"agency-front-desk": {
		label: "Agency: front desk",
		note: "A receptionist on the phone greets a visitor, writes the name in a note book, gives a coffee and asks the visitor to wait. A staff member walks past with a clipboard.",
		actors: [
			{
				name: "Receptionist", mode: "figure", value: FIGURES.blueTop, tile: [2, 0],
				clips: [
					sit(4, 10, { hand: "carry", handItem: ITEM.phone, gesture: "spk" }),
					blink("sit", 4, { hand: "carry", handItem: ITEM.phone }),
					sit(4, 5, { hand: "carry", handItem: ITEM.phone }),
					sit(4, 8, { wave: true, gesture: "sml", headTurn: 1 }),
					sit(4, 8, { gesture: "spk", headTurn: 1 }),
					sit(4, 8, { hand: "carry", handItem: ITEM.notebook, gesture: "sml", headTurn: 1 }),
					sit(4, 4, { hand: "carry", handItem: CUP, gesture: "sml", headTurn: 1 }),
					sit(4, 4, { gesture: "sml", headTurn: 1 }),
					sit(4, 16, { hand: "carry", handItem: ITEM.phone, gesture: "spk" }),
				],
			},
			{
				name: "Visitor", mode: "figure", value: FIGURES.redShirt, tile: [-2, 1],
				clips: [
					walk(2, 12, { gesture: "sml" }),
					stand(1, 4),
					stand(1, 8, { wave: true, gesture: "sml" }),
					stand(1, 8, { gesture: "sml" }),
					stand(1, 8, { gesture: "spk" }),
					stand(1, 4, { gesture: "srp" }),
					stand(1, 4, { hand: "carry", handItem: CUP, gesture: "sml" }),
					walk(4, 8, { hand: "carry", handItem: CUP }),
					sit(2, 8, { hand: "drink", handItem: CUP }),
				],
			},
			{
				name: "Staff", mode: "figure", value: FIGURES.whiteCoat, tile: [5, -2],
				clips: [
					stand(4, 16, { hand: "carry", handItem: ITEM.clipboard }),
					walk(6, 24, { hand: "carry", handItem: ITEM.clipboard }),
					walk(2, 24, { hand: "carry", handItem: ITEM.clipboard, gesture: "sml" }),
				],
			},
		],
	},
	"wedding": {
		label: "Wedding",
		note: "The couple walks in side by side. The host speaks, the couple says yes and shows hearts, and friends cheer with a balloon and a heart sign.",
		actors: [
			{
				name: "Groom", mode: "figure", value: FIGURES.whiteTeeBlackPants, tile: [-1, 0],
				clips: [
					walk(2, 12, { gesture: "sml" }),
					stand(3, 4, { gesture: "sml" }),
					stand(3, 8, { gesture: "spk" }),
					stand(3, 8, { sign: 11, gesture: "sml" }),
					stand(3, 8, { wave: true, gesture: "sml" }),
					blink("stand", 3),
					stand(3, 7, { gesture: "sml" }),
				],
			},
			{
				name: "Bride", mode: "figure", value: FIGURES.redDress, tile: [-1, 1],
				clips: [
					walk(2, 12, { gesture: "sml" }),
					stand(3, 12, { gesture: "sml" }),
					stand(3, 8, { sign: 11, gesture: "sml" }),
					blink("stand", 3),
					stand(3, 7, { wave: true, gesture: "sml" }),
					stand(3, 8, { gesture: "sml" }),
				],
			},
			{
				name: "Host", mode: "figure", value: FIGURES.whiteCoat, tile: [3, -1],
				clips: [
					stand(4, 12, { gesture: "sml" }),
					stand(4, 12, { gesture: "spk", headTurn: 1 }),
					stand(4, 8, { gesture: "sml", headTurn: 1 }),
					stand(4, 8, { wave: true, gesture: "sml" }),
					blink("stand", 4),
					stand(4, 7, { gesture: "sml" }),
				],
			},
			{
				name: "Balloon friend", mode: "figure", value: FIGURES.blondHair, tile: [5, 2],
				clips: [
					stand(5, 20, { hand: "carry", handItem: ITEM.pinkBalloon, gesture: "sml" }),
					stand(5, 10, { hand: "carry", handItem: ITEM.pinkBalloon, wave: true, gesture: "sml" }),
					blink("stand", 5, { hand: "carry", handItem: ITEM.pinkBalloon }),
					stand(5, 17, { hand: "carry", handItem: ITEM.pinkBalloon, gesture: "sml" }),
				],
			},
			{
				name: "Heart friend", mode: "figure", value: FIGURES.blueTop, tile: [0, 3],
				clips: [
					stand(2, 20, { gesture: "sml" }),
					stand(2, 14, { sign: 11, gesture: "sml" }),
					stand(2, 14, { wave: true, gesture: "sml" }),
				],
			},
		],
	},
	"musical-chairs": {
		label: "Musical chairs",
		note: "Four players walk around the room. On the ! sign three of them sit down fast. The one left standing gets a red card and walks away sad.",
		actors: [
			{
				name: "Player 1", mode: "figure", value: FIGURES.redShirt, tile: [0, 0],
				clips: [walk(2, 12, { gesture: "sml" }), walk(4, 12, { gesture: "sml" }), sit(4, 10, { gesture: "sml" }), blink("sit", 4), sit(4, 13, { gesture: "sml" })],
			},
			{
				name: "Player 2", mode: "figure", value: FIGURES.orangeTop, tile: [3, 0],
				clips: [walk(4, 12, { gesture: "sml" }), walk(6, 12, { gesture: "sml" }), sit(6, 12, { gesture: "sml" }), sit(6, 12, { gesture: "spk" })],
			},
			{
				name: "Player 3", mode: "figure", value: FIGURES.blueTop, tile: [0, 3],
				clips: [walk(0, 12, { gesture: "sml" }), walk(2, 12, { gesture: "sml" }), sit(2, 10, { gesture: "sml" }), blink("sit", 2), sit(2, 13, { gesture: "sml" })],
			},
			{
				name: "Too slow", mode: "figure", value: FIGURES.greyBeanie, tile: [3, 3],
				clips: [
					walk(6, 12, { gesture: "sml" }),
					walk(0, 12, { gesture: "sml" }),
					stand(3, 4, { gesture: "srp" }),
					stand(3, 8, { gesture: "sad" }),
					stand(5, 2, { gesture: "sad" }),
					walk(5, 8, { gesture: "sad" }),
					stand(5, 2, { gesture: "sad" }),
				],
			},
			{
				// Outside the circle, so the players do not walk through the host.
				name: "Host", mode: "figure", value: FIGURES.whiteTeeBlackPants, tile: [5, -1],
				clips: [
					stand(4, 8, { gesture: "spk" }),
					stand(4, 8, { gesture: "sml" }),
					blink("stand", 4),
					stand(4, 7, { gesture: "sml" }),
					stand(4, 4, { sign: 13, gesture: "agr" }),
					stand(4, 4, { gesture: "srp" }),
					stand(4, 12, { sign: 16, gesture: "agr" }),
					stand(4, 4, { gesture: "sml" }),
				],
			},
		],
	},
	"hospital": {
		label: "Hospital emergency",
		note: "A patient faints. A friend runs for help, the doctor runs in with a syringe and gives a shot, and the patient sits up and waves.",
		actors: [
			{
				name: "Patient", mode: "figure", value: FIGURES.redShirt, tile: [2, 1],
				clips: [
					stand(2, 6, { gesture: "sml" }),
					stand(2, 2, { gesture: "srp" }),
					lie(2, 22, { gesture: "eyb" }),
					lie(2, 2, { gesture: "srp" }),
					sit(2, 6, { gesture: "sml" }),
					stand(2, 10, { wave: true, gesture: "sml" }),
				],
			},
			{
				name: "Friend", mode: "figure", value: FIGURES.blondHair, tile: [3, 3],
				clips: [
					stand(5, 8, { gesture: "srp" }),
					run(2, 8, { gesture: "srp" }),
					stand(2, 4, { gesture: "spk" }),
					run(6, 8, { gesture: "srp" }),
					stand(5, 10, { gesture: "sad" }),
					stand(5, 10, { gesture: "sml" }),
				],
			},
			{
				name: "Doctor", mode: "figure", value: FIGURES.whiteCoat, tile: [8, 1],
				clips: [
					stand(6, 16, { hand: "carry", handItem: ITEM.syringe }),
					run(6, 8, { hand: "carry", handItem: ITEM.syringe, gesture: "agr" }),
					stand(6, 6, { hand: "carry", handItem: ITEM.syringe, gesture: "spk" }),
					stand(6, 4, { hand: "carry", handItem: ITEM.syringe, gesture: "agr" }),
					stand(5, 6, { gesture: "sml" }),
					stand(5, 8, { wave: true, gesture: "sml" }),
				],
			},
		],
	},
	"ghost-prank": {
		label: "Ghost prank",
		note: "A grey friend lies still on the floor. Two friends walk past talking, the ghost jumps up with a skull sign, and they run away screaming. Then the ghost lies down again.",
		actors: [
			{
				name: "Ghost", mode: "figure", value: FIGURES.greySkin, tile: [3, 1],
				clips: [
					lie(4, 16, { gesture: "eyb" }),
					lie(4, 1, { gesture: "agr" }),
					stand(4, 1, { gesture: "agr" }),
					stand(4, 12, { sign: 12, gesture: "agr" }),
					stand(4, 4, { gesture: "sml" }),
					lie(4, 14, { gesture: "eyb" }),
				],
			},
			{
				name: "Talker", mode: "figure", value: FIGURES.orangeTop, tile: [0, 3],
				clips: [
					walk(2, 16, { gesture: "spk" }),
					stand(2, 2, { gesture: "srp" }),
					stand(6, 4, { gesture: "srp" }),
					run(6, 8, { gesture: "srp" }),
					stand(2, 18, { gesture: "sad" }),
				],
			},
			{
				name: "Listener", mode: "figure", value: FIGURES.whiteShirt, tile: [-1, 4],
				clips: [
					walk(2, 16, { gesture: "sml" }),
					stand(2, 2, { gesture: "srp" }),
					stand(6, 4, { gesture: "srp" }),
					run(6, 8, { gesture: "srp" }),
					stand(2, 18, { gesture: "srp" }),
				],
			},
		],
	},
	"cafe-queue": {
		label: "Café queue",
		note: "Three customers wait in line. The barista gives each one a coffee in turn. The last one gets a pink drink by mistake and gets angry.",
		actors: [
			{
				name: "Barista", mode: "figure", value: FIGURES.whiteCoat, tile: [3, -1],
				clips: [
					stand(4, 4, { hand: "carry", handItem: CUP, gesture: "sml", headTurn: 1 }),
					stand(4, 14, { gesture: "sml", headTurn: 1 }),
					stand(4, 4, { gesture: "spk", headTurn: 1 }),
					stand(4, 4, { hand: "carry", handItem: CUP, gesture: "sml", headTurn: 1 }),
					stand(4, 8, { gesture: "sml", headTurn: 1 }),
					blink("stand", 4, { headTurn: 1 }),
					stand(4, 7, { headTurn: 1 }),
					stand(4, 2, { hand: "carry", handItem: PINK_DRINK, gesture: "spk", headTurn: 1 }),
					stand(4, 4, { gesture: "srp", headTurn: 1 }),
				],
			},
			{
				name: "Customer 1", mode: "figure", value: FIGURES.redShirt, tile: [2, 0],
				clips: [
					stand(1, 4, { gesture: "spk" }),
					stand(1, 6, { hand: "carry", handItem: CUP, gesture: "sml" }),
					walk(3, 8, { hand: "carry", handItem: CUP }),
					stand(3, 10, { hand: "drink", handItem: CUP }),
					stand(3, 20, { hand: "carry", handItem: CUP, gesture: "sml" }),
				],
			},
			{
				name: "Customer 2", mode: "figure", value: FIGURES.blueTop, tile: [1, 1],
				clips: [
					stand(1, 18, { gesture: "sml" }),
					walk(1, 4),
					stand(1, 4, { gesture: "spk" }),
					stand(1, 8, { hand: "carry", handItem: CUP, gesture: "sml" }),
					walk(4, 8, { hand: "carry", handItem: CUP }),
					stand(3, 6, { hand: "drink", handItem: CUP }),
				],
			},
			{
				name: "Customer 3", mode: "figure", value: FIGURES.blondHair, tile: [0, 2],
				clips: [
					stand(1, 18),
					walk(1, 4),
					stand(1, 16, { gesture: "sml" }),
					walk(1, 4),
					stand(1, 2, { gesture: "spk" }),
					stand(1, 4, { hand: "carry", handItem: PINK_DRINK, gesture: "agr" }),
				],
			},
		],
	},
	"dance-off": {
		label: "Dance-off",
		note: "Two dancers spin in turn. Three judges score them with 10, 9 and a heart, and the winner gets the trophy.",
		actors: [
			{
				name: "Judge 1", mode: "figure", value: FIGURES.orangeTop, tile: [-1, 1],
				clips: [stand(3, 14, { gesture: "sml" }), blink("stand", 3), stand(3, 17), stand(3, 8, { sign: 10, gesture: "sml" }), stand(3, 8, { wave: true, gesture: "sml" })],
			},
			{
				name: "Judge 2", mode: "figure", value: FIGURES.witchHat, tile: [0, 0],
				clips: [
					stand(3, 32, { hand: "carry", handItem: ITEM.trophy, gesture: "sml" }),
					stand(3, 8, { sign: 9, gesture: "sml" }),
					stand(3, 8, { wave: true, gesture: "sml" }),
				],
			},
			{
				name: "Judge 3", mode: "figure", value: FIGURES.blueTop, tile: [1, -1],
				clips: [stand(3, 20, { gesture: "sml" }), blink("stand", 3), stand(3, 11, { gesture: "srp" }), stand(3, 8, { sign: 11, gesture: "sml" }), stand(3, 8, { wave: true, gesture: "sml" })],
			},
			{
				name: "Dancer 1", mode: "figure", value: FIGURES.redShirt, tile: [3, 4],
				clips: [
					...[3, 4, 5, 6, 7, 0, 1, 2].map((d) => stand(d, 2, { wave: true, gesture: "sml" })),
					stand(3, 16, { gesture: "sml" }),
					stand(3, 8, { gesture: "srp" }),
					stand(3, 8, { hand: "carry", handItem: ITEM.trophy, wave: true, gesture: "sml" }),
				],
			},
			{
				name: "Dancer 2", mode: "figure", value: FIGURES.redDress, tile: [5, 2],
				clips: [
					stand(3, 16, { gesture: "sml" }),
					...[3, 2, 1, 0, 7, 6, 5, 4].map((d) => stand(d, 2, { wave: true, gesture: "sml" })),
					stand(3, 8, { gesture: "srp" }),
					stand(3, 8, { gesture: "sad" }),
				],
			},
		],
	},
	"snow-day": {
		label: "Snow day",
		note: "Two friends have a snowball fight. One puts a carrot nose on a snowman while a friend pats it. One runs a lap and drinks hot chocolate, one makes a snow angel.",
		bg: "#669BBC",
		floor: "tiles",
		actors: [
			{
				name: "Snowman builder", mode: "figure", value: FIGURES.santaHat, tile: [2, 4],
				clips: [
					stand(3, 12, carry(ITEM.carrot, { gesture: "sml" })),
					stand(3, 8, carry(ITEM.carrot, { wave: true, gesture: "sml" })),
					blink("stand", 3),
					stand(3, 11, { gesture: "sml" }),
					stand(3, 8, { gesture: "spk", headTurn: 1 }),
					stand(3, 8, { wave: true, gesture: "sml" }),
					stand(3, 16, { gesture: "sml" }),
				],
			},
			{
				name: "Snow patter", mode: "figure", value: FIGURES.blondBobble, tile: [4, 5],
				clips: [
					sit(6, 12, { gesture: "sml" }),
					sit(6, 8, { wave: true, gesture: "sml" }),
					sit(6, 8, { gesture: "srp" }),
					blink("sit", 6),
					sit(6, 15, { wave: true, gesture: "sml" }),
					sit(6, 20, { gesture: "sml" }),
				],
			},
			{
				// Throw (wave), get hit (surprised), throw again, then a smiley sign.
				name: "Snowball thrower", mode: "figure", value: FIGURES.bearBeanie, tile: [0, 0],
				clips: [
					stand(1, 6, { gesture: "agr" }),
					stand(1, 6, { wave: true, gesture: "agr" }),
					stand(1, 6, { gesture: "sml" }),
					stand(1, 6, { gesture: "srp" }),
					stand(1, 4, { gesture: "sad" }),
					stand(1, 6, { gesture: "agr" }),
					stand(1, 6, { wave: true, gesture: "agr" }),
					stand(1, 8, { gesture: "sml" }),
					stand(1, 16, { gesture: "sml", sign: 15 }),
				],
			},
			{
				name: "Snowball catcher", mode: "figure", value: FIGURES.penguinHatDress, tile: [2, -2],
				clips: [
					stand(5, 12, { gesture: "sml" }),
					stand(5, 6, { gesture: "srp" }),
					stand(5, 6, { wave: true, gesture: "agr" }),
					stand(5, 6, { gesture: "sml" }),
					stand(5, 8, { gesture: "srp" }),
					stand(5, 6, { wave: true, gesture: "agr" }),
					stand(5, 4, { gesture: "sml" }),
					stand(5, 16, { gesture: "sml", sign: 15 }),
				],
			},
			{
				name: "Lap runner", mode: "figure", value: FIGURES.penguinHatWhite, tile: [5, -3],
				clips: [
					...[2, 4, 6, 0].map((d) => run(d, 8, { gesture: "sml" })),
					stand(3, 12, sip(ITEM.hotChocolate)),
					stand(3, 8, carry(ITEM.hotChocolate, { gesture: "sml" })),
					blink("stand", 3, carry(ITEM.hotChocolate)),
					stand(3, 11, carry(ITEM.hotChocolate, { gesture: "sml" })),
				],
			},
			{
				// Snow angel: lie down, roll a little, roll back.
				name: "Snow angel", mode: "figure", value: FIGURES.bobbleBeanie, tile: [-2, 6],
				clips: [
					lie(2, 10, { gesture: "sml" }),
					lie(2, 2, { gesture: "eyb" }),
					...roll(2, 8, ["eyb", "sml", "srp", "sml"]),
					lie(2, 6, { gesture: "sml" }),
					...roll(6, 8, ["eyb", "sml", "srp", "sml"]),
					lie(2, 14, { gesture: "sml" }),
					lie(2, 2, { gesture: "eyb" }),
					lie(2, 14, { gesture: "sml" }),
				],
			},
		],
	},
	"sledding": {
		label: "Sledding down the hill",
		note: "Three friends take turns: sit down, slide down the hill on the belly, cheer and walk back up. A fan and a photographer wait at the bottom.",
		bg: "#ffffff",
		floor: "tiles",
		actors: [
			// 80 frames each. Each sledder waits its turn, so the slides follow one another.
			...[[0, 0, FIGURES.santaHat, "Sledder 1"], [8, 1, FIGURES.bearBeanie, "Sledder 2"], [16, 2, FIGURES.blondBobble, "Sledder 3"]].map(([wait, lane, value, name]) => ({
				name, mode: "figure", value, tile: [0, lane],
				clips: [
					...(wait ? [stand(2, wait, { gesture: "sml" })] : []),
					sit(2, 4, { gesture: "sml" }),
					slide(2, 12, { gesture: "srp" }),
					lie(2, 4, { gesture: "sml" }),
					stand(2, 6, { wave: true, gesture: "sml" }),
					walk(6, 24, { gesture: "sml" }),
					stand(2, 30 - wait, { gesture: "sml" }),
				],
			})),
			{
				name: "Photographer", mode: "figure", value: FIGURES.penguinHatWhite, tile: [8, -1],
				clips: [
					stand(4, 16, carry(ITEM.camera, { gesture: "sml" })),
					stand(4, 6, carry(ITEM.camera, { gesture: "srp" })),
					stand(4, 18, carry(ITEM.camera, { gesture: "sml" })),
					blink("stand", 4, carry(ITEM.camera)),
					stand(4, 15, carry(ITEM.camera, { gesture: "sml" })),
					stand(4, 8, carry(ITEM.camera, { gesture: "spk" })),
					stand(4, 16, carry(ITEM.camera, { gesture: "sml" })),
				],
			},
			{
				name: "Fan", mode: "figure", value: FIGURES.penguinHatDress, tile: [8, 3],
				clips: [
					stand(6, 16, { gesture: "sml" }),
					stand(6, 8, { wave: true, gesture: "srp" }),
					stand(6, 8, { wave: true, gesture: "sml" }),
					stand(6, 8, { wave: true, gesture: "sml", sign: 13 }),
					stand(6, 16, { gesture: "sml" }),
					blink("stand", 6),
					stand(6, 23, { gesture: "sml" }),
				],
			},
			{
				name: "Hot chocolate", mode: "figure", value: FIGURES.bobbleBeanie, tile: [-2, 1],
				clips: [
					stand(2, 12, carry(ITEM.luxuryCocoa, { gesture: "sml" })),
					stand(2, 12, sip(ITEM.luxuryCocoa)),
					stand(2, 16, carry(ITEM.luxuryCocoa, { gesture: "spk" })),
					blink("stand", 2, carry(ITEM.luxuryCocoa)),
					stand(2, 15, carry(ITEM.luxuryCocoa, { gesture: "sml" })),
					stand(2, 12, sip(ITEM.luxuryCocoa)),
					stand(2, 12, carry(ITEM.luxuryCocoa, { gesture: "sml" })),
				],
			},
		],
	},
	"cocoa-night": {
		label: "Cocoa night",
		note: "Four friends sit in a circle with hot chocolate, a marshmallow and a candle. One brings a present and shows a heart, one brings a gingerbread man.",
		bg: "#003049",
		floor: "tiles",
		actors: [
			// The circle is around tile [3, 3].
			{
				name: "Cocoa friend 1", mode: "figure", value: FIGURES.santaHat, tile: [1, 3],
				clips: [
					sit(2, 12, sip(ITEM.hotChocolate)), sit(2, 12, carry(ITEM.hotChocolate, { gesture: "sml" })),
					blink("sit", 2, carry(ITEM.hotChocolate)), sit(2, 11, carry(ITEM.hotChocolate, { gesture: "spk" })),
					sit(2, 12, sip(ITEM.hotChocolate)), sit(2, 24, carry(ITEM.hotChocolate, { gesture: "sml" })),
				],
			},
			{
				name: "Cocoa friend 2", mode: "figure", value: FIGURES.penguinHatDress, tile: [5, 3],
				clips: [
					sit(6, 8, carry(ITEM.marshmallow, { gesture: "sml" })), sit(6, 12, carry(ITEM.marshmallow, { gesture: "spk" })),
					sit(6, 12, carry(ITEM.marshmallow, { gesture: "sml" })), blink("sit", 6, carry(ITEM.marshmallow)),
					sit(6, 15, carry(ITEM.marshmallow, { gesture: "sml", wave: true })), sit(6, 24, carry(ITEM.marshmallow, { gesture: "sml" })),
				],
			},
			{
				name: "Cocoa friend 3", mode: "figure", value: FIGURES.blondBobble, tile: [3, 1],
				clips: [
					sit(4, 16, sip(ITEM.luxuryCocoa)), sit(4, 12, carry(ITEM.luxuryCocoa, { gesture: "sml" })),
					sit(4, 8, carry(ITEM.luxuryCocoa, { gesture: "srp" })), blink("sit", 4, carry(ITEM.luxuryCocoa)),
					sit(4, 11, carry(ITEM.luxuryCocoa, { gesture: "sml" })), sit(4, 24, sip(ITEM.luxuryCocoa)),
				],
			},
			{
				name: "Cocoa friend 4", mode: "figure", value: FIGURES.penguinHatWhite, tile: [3, 5],
				clips: [
					sit(0, 12, carry(ITEM.candle, { gesture: "sml" })), sit(0, 16, carry(ITEM.candle, { gesture: "spk" })),
					blink("sit", 0, carry(ITEM.candle)), sit(0, 15, carry(ITEM.candle, { gesture: "sml" })),
					sit(0, 12, carry(ITEM.candle, { gesture: "sml", headTurn: 1 })), sit(0, 16, carry(ITEM.candle, { gesture: "sml" })),
				],
			},
			{
				name: "Present bringer", mode: "figure", value: FIGURES.bearBeanie, tile: [3, -3],
				clips: [
					walk(4, 12, carry(ITEM.present, { gesture: "sml" })),
					stand(4, 8, carry(ITEM.present, { gesture: "spk" })),
					stand(4, 8, carry(ITEM.present, { wave: true, gesture: "sml" })),
					stand(4, 8, { sign: 11, gesture: "sml" }),
					stand(4, 12, { gesture: "sml" }),
					walk(0, 12, { gesture: "sml" }),
					stand(4, 12, { gesture: "sml" }),
				],
			},
			{
				name: "Gingerbread baker", mode: "figure", value: FIGURES.bobbleBeanie, tile: [8, 5],
				clips: [
					stand(6, 16, carry(ITEM.gingerbread, { gesture: "sml" })),
					walk(6, 8, carry(ITEM.gingerbread, { gesture: "sml" })),
					stand(6, 12, carry(ITEM.gingerbread, { gesture: "spk" })),
					stand(6, 8, carry(ITEM.gingerbread, { wave: true, gesture: "sml" })),
					walk(2, 8, carry(ITEM.gingerbread, { gesture: "sml" })),
					stand(6, 20, carry(ITEM.gingerbread, { gesture: "sml" })),
				],
			},
		],
	},
	"wave-and-split": {
		label: "Wave and split",
		note: "Six friends stand in a row and wave. The three on the left walk left, the three on the right walk right, then all walk back and face you.",
		bg: "#669BBC",
		// No floor: a floor under a sideways walk grows into a very large diamond.
		floor: "",
		// Tiles [i, -i] are on one screen row, one tile apart. 64 frames each.
		actors: [FIGURES.santaHat, FIGURES.bearBeanie, FIGURES.blondBobble, FIGURES.penguinHatDress, FIGURES.penguinHatWhite, FIGURES.bobbleBeanie].map((value, i) => {
			const away = i < 3 ? 5 : 1;
			const back = away === 5 ? 1 : 5;
			return {
				name: `${i < 3 ? "Left" : "Right"} ${i < 3 ? i + 1 : i - 2}`, mode: "figure", value, tile: [i, -i],
				clips: [
					stand(3, 8, { gesture: "sml" }),
					stand(3, 12, { wave: true, gesture: "sml" }),
					stand(away, 4, { gesture: "sml" }),
					walk(away, 12, { gesture: "sml" }),
					stand(away, 8, { gesture: "sml" }),
					stand(back, 4, { gesture: "sml" }),
					walk(back, 12, { gesture: "sml" }),
					stand(3, 4, { gesture: "sml" }),
				],
			};
		}),
	},
};
