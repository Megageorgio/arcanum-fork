import { reactive, toRaw } from "vue";
import Game from "@/game";
import Profile from "modules/profile";
import Settings from "modules/settings";

/**
 * Things with a use of their own. Resources, characters, encounters, classes and effects can't be put into a slot.
 */
const SLOT_TYPES = new Set([
	"task",
	"upgrade",
	"quest",
	"spell",
	"skill",
	"furniture",
	"home",
	"locale",
	"dungeon",
	"clash",
	"potion",
]);

const same = (a, b) => a != null && toRaw(a) === toRaw(b);

export function canSlot(it) {
	if (!it || typeof it !== "object" || Array.isArray(it) || !it.id) return false;
	if (it.instanced) return Boolean(it.consume || it.use || it.type === "spell");
	return SLOT_TYPES.has(it.type);
}

/**
 * Slots of the active bar in keyboard order.
 * @returns {{num:number, slot:QuickSlot, mine:boolean}[]}
 */
export function slotList(it) {
	return reactive(Game.state).bars.active.slots.map((slot, i) => ({
		num: (i + 1) % 10,
		slot,
		mine: same(slot.item, it),
	}));
}

/**
 * Put an item into a slot, or take it out if it is already there.
 * @param {number} num - number on the keyboard, 0 is the last slot.
 */
export function toggleSlot(it, num) {
	const state = reactive(Game.state);
	if (same(state.getQuickSlot(num).item, it)) state.bars.active.clear(num > 0 ? num - 1 : 9);
	else if (canSlot(it)) state.setQuickSlot(it, num);
}

/** The object shared with the Favourites list of the main tab. */
function favourites() {
	const main = Settings.getSubVars("main");
	if (!main.favourite) main.favourite = {};
	return reactive(main.favourite);
}

export const isFavourite = it => Boolean(favourites()[it.id]);

/**
 * Only entries which the Favourites list can show.
 */
export function canFavourite(it) {
	if (!it || !it.id || Array.isArray(it)) return false;
	const { tasks, upgrades, quests, classes } = Game.state;
	const listed = [tasks, Profile.hall?.tasks, upgrades, quests, classes].some(list => list?.some(v => same(v, it)));
	if (!listed) return false;
	return isFavourite(it) || !(it.disabled === true || it.locks > 0 || it.locked !== false || it.maxed());
}

export function toggleFavourite(it) {
	if (canFavourite(it)) favourites()[it.id] = !isFavourite(it);
}
