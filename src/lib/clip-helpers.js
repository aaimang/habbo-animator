/**
 * Clip helpers shared by the Animator page and the Group scene page.
 *
 * Short builders for clips, the sign names and the hand items the
 * examples use. Needs lib/clip-renderer.js (defaultClip) first.
 */

/**
 * A page clip. Same as an engine Clip, but the head is stored as a turn
 * (-1, 0, 1) from the body, because the imager only turns the head one step.
 * @typedef {Clip & { headTurn: number }} PageClip
 */

/** @param {Partial<PageClip>} over */
function newClip(over = {}) {
	const c = defaultClip(over);
	c.headTurn = over.headTurn ?? 0;
	return c;
}

/* Short helpers for the example timelines. Frames are at 8 fps. */
/** Walk and move. 4 frames = 1 tile at "Normal" speed. */
const walk = (body, frames, o = {}) => newClip({ pose: "walk", move: true, body, frames, ...o });
/** Stand still. */
const stand = (body, frames, o = {}) => newClip({ pose: "stand", move: false, body, frames, ...o });
/** Sit on the floor. */
const sit = (body, frames, o = {}) => newClip({ pose: "sit", move: false, body, frames, ...o });
/** Run: walk at 2 frames per tile. */
const run = (body, frames, o = {}) => walk(body, frames, { tileFrames: 2, ...o });
/** Lie still on the floor. */
const lie = (body, frames, o = {}) => newClip({ pose: "lay", move: false, body, frames, ...o });
/**
 * Roll on the floor: 1-frame Lay clips that move, with the face changing
 * each frame so the roll looks alive.
 * @param {number} body Direction to roll in.
 * @param {number} frames Length. 4 frames = 1 tile.
 * @param {string[]} faces Faces to cycle through.
 */
const roll = (body, frames, faces = ["eyb", "sad", "agr", "srp"]) =>
	Array.from({ length: frames }, (_, i) =>
		newClip({ pose: "lay", move: true, body, frames: 1, tileFrames: 4, gesture: faces[i % faces.length] }));
/** One frame with closed eyes. A blink makes a still pose look alive. */
const blink = (pose, body, o = {}) => newClip({ pose, move: false, body, frames: 1, ...o, gesture: "eyb" });

/** Sign ids, checked in the imager. */
const SIGNS = {
	0: "0", 1: "1", 2: "2", 3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8", 9: "9", 10: "10",
	11: "Heart", 12: "Skull", 13: "Exclamation mark", 14: "Football", 15: "Smiley", 16: "Red card", 17: "Yellow card",
};
/** Habbo hand item IDs used by the examples (names from lib/hand-items.js). */
const CUP = 8; // Regular coffee
const PINK_DRINK = 25; // Love potion
const PRESENT = 1026;
const COLA = 19; // Habbo Cola
const ICE_CREAM = 4; // Vanilla ice-cream
const ENERGY_DRINK = 102;
const DUMBBELL = 108;
const TROPHY = 74; // Toasting Goblet
const ROSE = 1000;
const RED_BOOK = 1003;
const PHONE = 1096; // Mobile phone

