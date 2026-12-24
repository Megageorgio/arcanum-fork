/** Used by the game when the setting is empty. */
const DEFAULT_FACTOR = 10;

/**
 * Real seconds the stored time lasts. One second of every multiple is ordinary time, only the rest is taken from the store.
 * @param {number} stored - stored seconds.
 * @param {number|string} factor - "Fastforward speed" setting.
 * @returns {?number} null if nothing is spent at this speed.
 */
export function secondsLeft(stored, factor) {
	const spent = (factor || DEFAULT_FACTOR) - 1;
	return spent > 0 ? Math.max(Number(stored) || 0, 0) / spent : null;
}

/**
 * @param {(key:string)=>string} tr - translation function.
 * @returns {string} for example "6 min 40 s at x10".
 */
export function timeLeftText(stored, factor, tr) {
	const left = secondsLeft(stored, factor);
	if (left === null) return "";

	const total = Math.ceil(left);
	const values = { h: Math.floor(total / 3600), m: Math.floor(total / 60) % 60, s: total % 60, n: Number(factor || DEFAULT_FACTOR) };
	const text = values.h ? tr("{h} h {m} min at x{n}") : values.m ? tr("{m} min {s} s at x{n}") : tr("{s} s at x{n}");
	return text.replace(/\{(\w)\}/g, (_, key) => values[key]);
}
