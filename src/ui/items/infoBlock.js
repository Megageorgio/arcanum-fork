import { DisplayItem } from "@/ui/items/displayItem";
import { RollOver } from "ui/popups/itemPopup.vue";

import { UNTAG } from "@/values/consts";
import { ARROW, OWN, SEP, plainPath } from "@/i18n/labels";

import Game from "@/game";
import { toRaw } from "vue";

/**
 * Name to use for object in current context.
 */
export const DisplayName = obj => {
	let it = RollOver.context?.getData(obj, false) ?? Game.getData(obj);
	if (!it) return obj;
	// names typed by the player must never be translated.
	const own = it.school === "crafted" || (Game.state?.player && toRaw(it) === toRaw(Game.state.player));
	return own ? OWN + it.name : it.name;
};

/** Join parts of a displayed path. The separator becomes a space in the English label. */
export const joinPath = (basePath, lastProp) => (basePath ? basePath + SEP + lastProp : lastProp);

export const CheckTypes = Object.freeze({
	COST: "cost",
	NEED: "need",
	FULL: "maxed",
	MOD: "mod", //TODO make mod check
});

function ignoreNewProp(basePath, lastProp) {
	return [basePath, lastProp];
}

function hidePath() {
	return undefined;
}

function modPath(basePath, lastProp) {
	return [basePath, lastProp + SEP + ARROW];
}

/**
 * Convert item path display based on next subprop.
 * Certain properties indicate the display path should be treated specially,
 * such as switching the order of 'max' or omitting 'base' and 'value' display.
 */
const PathConversions = {
	mod: modPath,
	runmod: modPath,
	siegemod: modPath,
	conditions: (basePath, lastProp) => [basePath, lastProp + SEP + "Conditions" + SEP + ARROW],
	base: ignoreNewProp,
	value: ignoreNewProp,
	statedata: ignoreNewProp,
	resilience: ignoreNewProp,
	rates: (basePath, lastProp, newProp) => [
		basePath + SEP + lastProp,
		newProp,
		(basePath, lastProp, newProp) => [basePath, newProp + SEP + "Rate"],
	],
	skipLocked: hidePath,
	first: (basePath, lastProp) => [basePath + SEP + lastProp, "First Invader"],
	attrition: (basePath, lastProp) => [
		basePath + SEP + lastProp,
		"Damage/s",
		(basePath, lastProp, newProp) => [basePath, newProp + SEP + lastProp],
	],
	max: (basePath, lastProp) => [basePath, "Max" + SEP + lastProp],
	min: (basePath, lastProp) => [basePath, "Min" + SEP + lastProp],
	range: ignoreNewProp,
	enchants: (basePath, lastProp) => [lastProp ? basePath + SEP + lastProp : basePath, "Enchants"],
	default: (basePath, lastProp, newProp) => {
		// no conversion func.
		if (newProp.startsWith(UNTAG)) {
			newProp = newProp.slice(UNTAG.length);
			newProp = DisplayName(newProp);
			newProp = "Existing" + SEP + newProp;
		} else {
			newProp = DisplayName(newProp);
		}

		const newBase = joinPath(basePath, lastProp);
		return [newBase, newProp]; //newProp becomes lastProp for deeper paths;
	},
};

/**
 * Convert display path based on current path object
 * and current property being displayed.
 * @param {string} basePath - base path up to prop
 * @param {string} lastProp - last property on the path (not included in base yet)
 * @param {string} newProp - next prop on path - NOT path tail.
 * The parts are joined with SEP, use plainPath() to get the English label.
 * @returns {[string|*,string]} path displayed. returns undefined if no information
 * should be displayed for this variable path.
 */
export const ConvertPath = (basePath, lastProp, newProp, pendingFunc) => {
	const func = pendingFunc ?? PathConversions[newProp] ?? PathConversions.default;
	return func(basePath, lastProp, newProp);
};

/**
 * Collection of display info.
 */
export class InfoBlock {
	/**
	 * Attempt to add a path to the current item being referred to.
	 * @param {string} p
	 * @param curItem
	 */
	static GetItem(p, curItem = null) {
		return curItem?.[p] || curItem || (RollOver.context?.getData(p, false) ?? Game.getData(p));
	}

	/** @param {boolean} [price=false] - the values are paid once, so lines remember what has to be paid. */
	constructor(price = false) {
		this.results = {};
		this.price = price;
	}

	clear() {
		this.results = {};
	}

	/**
	 * @param {string} itemName - label, or a path made by ConvertPath.
	 * @param {?object} chance - parts of a chanced loot line, see DisplayItem.
	 */
	add(itemName, value, isRate = false, checkType = null, ref = null, testfunc = null, itemRef = null, chance = null) {
		// what the game compares, before the sign is changed for display.
		const amount = value;
		if (ref && ref.reverseDisplay) value = -value;

		// results are keyed and summed by the English label, the path is only kept to translate it.
		let path = chance?.path ?? (typeof itemName === "string" ? itemName : null);
		if (typeof itemName === "string") itemName = plainPath(itemName);

		let cur = this.results[itemName];
		let ctx = RollOver.context;

		if (cur === undefined) {
			let isAvailable = true;

			if (ref instanceof Object && checkType && toRaw(ctx) === Game) {
				if (checkType === CheckTypes.NEED && ref.fillsRequire instanceof Function)
					isAvailable &&= ref.fillsRequire(ctx);
				if (checkType === CheckTypes.COST && ref.canPay instanceof Function && !(ref.isRecipe || ref.instanced))
					isAvailable &&= ref.canPay(amount);
				if (checkType === CheckTypes.COST && (ref.isRecipe || ref.instanced)) {
					let CheckObj = {};
					CheckObj[ref.id] = amount;
					isAvailable &&= Game.canPay(CheckObj);
				}
				if (checkType === CheckTypes.FULL && ref.maxed instanceof Function) isAvailable &&= !ref.maxed();
			}
			if (checkType === CheckTypes.NEED && testfunc instanceof Function) {
				isAvailable &&= testfunc(Game.gdata, itemRef, Game.state);
				itemName = testfunc.toString();
				path = null;
			}
			if (value.toString() !== "0") {
				let itm = RollOver.item;
				let currLength = itm?.length ? (itm.length - itm.exp) / itm.rate : null;
				let maxLength = itm?.length ? itm.length / itm.rate : null;
				const item = new DisplayItem(itemName, value, isRate, isAvailable, maxLength, currLength);
				item.path = path;
				item.chance = chance;
				if (this.price && checkType === CheckTypes.COST && ref && toRaw(ctx) === Game) item.price = { ref, amount };
				this.results[itemName] = item;
			}
		} else {
			cur.add(value);
			// lines with the same name are summed. The sum is only a price if it is paid with the same thing.
			if (cur.price) cur.price = cur.price.ref === ref ? { ref, amount: +cur.price.amount + +amount } : null;
		}
	}
}
