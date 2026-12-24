import Game from "@/game";
import RevStat from "@/items/revStat";
import TagSet from "@/composites/tagset";
import Stat from "@/values/rvals/stat";
import { TYP_RANGE } from "@/values/consts";
import { formatNumber } from "@/util/format";

/**
 * Whether a resource is really at its limit. The numbers on the screen are rounded down, so 10.1 of 10.9
 * looks like 10/10 and still has room.
 * A limit of zero is not reported, there is nothing to fill yet.
 */
export function isFull(it) {
	const max = it?.max == null ? 0 : +it.max;
	if (!(max > 0)) return false;
	// adding fractions can end up a hair below the limit.
	return +it.value >= max - 1e-9 * max;
}

/** Whole prices are compared in whole numbers, the others up to two decimals. */
const stepOf = price => (Number.isInteger(price) ? 1 : 100);

/** Amounts are listed rounded down, so what is missing is rounded up. */
const roundUp = (amount, step) => Math.max(Math.ceil(amount * step - 1e-6), 1) / step;
const roundDown = (amount, step) => Math.floor(amount * step + 1e-6) / step;

/** The limit of something the player has not discovered or can't see is not told. */
const isKnown = it => it.locked === false && it.disabled !== true && !(it.locks > 0) && it.hide !== true;

/**
 * What is missing to pay a price once.
 * @param {object} ref - what the price is paid with.
 * @param {number|RValue} amount - the price as the game charges it, modifiers included.
 * @param {Inventory} [inventory] - where items are taken from.
 * @returns {?{missing:number, limit:?{max:number, needed:number, below:number}}} limit is only there if it is
 * known and the price exceeds it.
 * null if the price can be paid, or if the missing amount can't be stated as one number.
 */
export function shortage(ref, amount, inventory = Game.state?.inventory) {
	if (!ref || amount == null || amount.type === TYP_RANGE || ref instanceof TagSet) return null;
	const price = Number(amount);
	if (!(price > 0)) return null;

	let have;
	let limit = null;
	if (ref instanceof RevStat) {
		// counts what is used up, so only the rest can be spent.
		limit = +ref.max;
		have = limit - ref.value;
	} else if (ref.instanced || ref.isRecipe) {
		const found = inventory?.findMatch(ref);
		// single items are not counted together by the game.
		if (found && !found.stack && price > 1) return null;
		have = found ? Math.max(+found.count || 0, price === 1 ? 1 : 0) : 0;
	} else if (ref instanceof Stat) {
		// a property, such as the limit of another resource. Without a minimum it can always be lowered.
		if (ref.min == null) return null;
		have = ref.base + ref.mBase - ref.min / (1 + ref.mPct);
	} else if (ref.canPay instanceof Function) {
		have = +ref.value;
		if (ref.max != null) limit = +ref.max;
	}
	if (!Number.isFinite(have) || have >= price) return null;

	const step = stepOf(price);
	const result = { missing: roundUp(price - have, step), limit: null };
	if (limit !== null && limit < price && isKnown(ref)) {
		const max = roundDown(limit, step);
		const needed = roundUp(price, step);
		// from the rounded numbers, so the three always add up.
		result.limit = { max, needed, below: roundUp(needed - max, step) };
	}
	return result;
}

/** Up to two decimals. */
export const showAmount = n => formatNumber(n, 2, false).toString().replace(/(\.\d)0$/, "$1");
