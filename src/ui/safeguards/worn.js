import { toRaw } from "vue";

/**
 * Worn items which use the same slot as the item.
 * @param {?Equip} equip
 * @param {?Item} item
 * @returns {Item[]}
 */
export function wornLike(equip, item) {
	const worn = equip?.slots?.[item?.slot]?.item;
	return [worn ?? []].flat().filter(it => it && toRaw(it) !== toRaw(item));
}
