import { toRaw } from "vue";

/**
 * What Game.trySell would do with every item of a list. The rules are repeated here, not changed.
 * @param {Game} game
 * @param {Item[]} items
 * @returns {{lines:{item:Item, count:number, income:Object.<string,number>}[], count:number, income:Object.<string,number>}}
 */
export function readSale(game, items) {
	const sale = { lines: [], count: 0, income: {} };
	for (const item of items) {
		if (item.value < 1 && !item.instanced) continue;

		const count = Math.max(1, +item.count || 1);
		const price = game.sellPrice(item);
		const income = {};
		// a price of zero counts as one, the same as in the sale itself.
		if (typeof price === "object") for (const key of Object.keys(price)) income[key] = count * (price[key] || 1);
		else income.gold = count * price;

		sale.lines.push({ item, count, income });
		sale.count += Math.floor(count);
		for (const key in income) sale.income[key] = (sale.income[key] ?? 0) + income[key];
	}
	return sale;
}

const sameIncome = (a, b) => {
	const keys = Object.keys(a);
	return keys.length === Object.keys(b).length && keys.every(key => a[key] === b[key]);
};

/**
 * @returns {boolean} true if both sales have the same items, counts and prices.
 */
export function sameSale(a, b) {
	return (
		a.lines.length === b.lines.length &&
		a.lines.every((line, i) => {
			const other = b.lines[i];
			return toRaw(line.item) === toRaw(other.item) && line.count === other.count && sameIncome(line.income, other.income);
		})
	);
}

/**
 * Part of the income which fits right now. The rest is lost.
 * @returns {?number} null if the resource has no limit.
 */
export function fittingIncome(res, amount) {
	// parts of a dismantled item are items themselves.
	if (!res?.max || res.isRecipe || res.instanced) return null;
	return Math.min(amount, Math.max(0, +res.max - +res.value - (+res.delta || 0)));
}

/** At most two decimals, never rounded up. */
export const roundIncome = v => Math.floor(v * 100 + 1e-6) / 100;
