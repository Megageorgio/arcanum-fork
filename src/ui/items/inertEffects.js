import Game from "@/game";

/**
 * Bonuses which are listed in the data but have no target in the game, so they do nothing.
 * Only confirmed cases, see docs/testing-audit-ru.md. The tooltip shows a note instead of
 * the promise. Both disappear by themselves as soon as the target exists.
 */
const INERT_TARGETS = ["dissection", "reanimation"];

const WHOLE = "The bonus from this action does not work in the current version.";
const PARTIAL = "One of the bonuses does not work in the current version. The others do.";

const INERT_ITEMS = {
	medicalmalpractice: ["dissection", WHOLE],
	graveyard: ["reanimation", PARTIAL],
	graveyard_soulkeeping: ["reanimation", PARTIAL],
	graveyard_warding: ["reanimation", PARTIAL],
};

/** @param {string} id - property on a displayed path. */
export const isInert = id => INERT_TARGETS.includes(id) && !Game.getData(id);

/** @returns {?string} note for the item tooltip. */
export const inertNote = id => {
	const [target, note] = (Object.hasOwn(INERT_ITEMS, id) && INERT_ITEMS[id]) || [];
	return note && isInert(target) ? note : null;
};
