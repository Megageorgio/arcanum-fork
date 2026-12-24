import { quickSplice } from "@/util/array";
import { CharmTargets, ConfuseTargets } from "@/values/combatVars";

export const NO_ATTACK = 2 ** 0;
export const NO_DODGE = 2 ** 1;
export const NO_SPELLS = 2 ** 2;
export const CONFUSED = 2 ** 3;
export const CHARMED = 2 ** 4;
export const TAUNTING = 2 ** 5;
export const HIDING = 2 ** 6;
export const DEFENSIVE = 2 ** 7;
export const NO_ONEXPIRE = 2 ** 8;
export const NO_ONDEATH = 2 ** 9;
export const NO_ONHIT = 2 ** 10;
export const NO_ONMISS = 2 ** 11;
export const NO_ONCURE = 2 ** 12;
export const NO_ONCONSUME = 2 ** 13;
export const NO_ONREMOVE_FLAG = 2 ** 14;
export const PROVOKING = 2 ** 15;
export const CAMOUFLAGED = 2 ** 16;

export const NO_ACT = NO_ATTACK + NO_DODGE + NO_SPELLS;
export const NO_COUNTER = NO_ONHIT + NO_ONMISS;
export const NO_ONREMOVE = NO_ONEXPIRE + NO_ONCURE + NO_ONCONSUME + NO_ONREMOVE_FLAG;

export const ParseFlags = list => {
	if (typeof list === "string") list = list.split(",");

	let f = 0;

	for (let i = list.length - 1; i >= 0; i--) {
		const v = list[i];
		if (v === "noact") f |= NO_ACT;
		else if (v === "noattack") f |= NO_ATTACK;
		else if (v === "nododge") f |= NO_DODGE;
		else if (v === "nocast") f |= NO_SPELLS;
		else if (v === "confused") f |= CONFUSED;
		else if (v === "charmed") f |= CHARMED;
		else if (v === "taunting") f |= TAUNTING;
		else if (v === "provoking") f |= PROVOKING;
		else if (v === "hiding") f |= HIDING;
		else if (v === "camouflaged") f |= CAMOUFLAGED;
		else if (v === "defensive") f |= DEFENSIVE;
		else if (v === "noonexpire") f |= NO_ONEXPIRE;
		else if (v === "noondeath") f |= NO_ONDEATH;
		else if (v === "noonhit") f |= NO_ONHIT;
		else if (v === "noonmiss") f |= NO_ONMISS;
		else if (v === "nocounter") f |= NO_COUNTER;
		else if (v === "nooncure") f |= NO_ONCURE;
		else if (v === "noonconsume") f |= NO_ONCONSUME;
		else if (v === "noonremove") f |= NO_ONREMOVE;
	}
	return f;
};

/**
 * State information about a character.
 */
export default class States {
	toJSON() {
		return undefined;
	}

	/**
	 * @property {.<number,Dot[]>} causes - causes of each state flag.
	 */
	get causes() {
		return this._causes;
	}
	set causes(v) {
		this._causes = v;
	}

	get flags() {
		return this._flags;
	}
	set flags(v) {
		this._flags = v;
	}

	get tags() {
		return this._tags;
	}
	set tags(v) {
		if (!v) return;
		if (typeof v === "string") this._tags = v.split(",").map(t => t.trim());
		else if (Array.isArray(v)) this._tags = v;
		else console.warn("Unknown tags in setter", v);
	}

	canCast() {
		return (this._flags & NO_SPELLS) === 0;
	}
	canAttack() {
		return (this._flags & NO_ATTACK) === 0;
	}
	canDodge() {
		return (this._flags & NO_DODGE) === 0;
	}

	/**
	 *
	 * @param {string} flag
	 * @returns {boolean}
	 */
	has(flag) {
		const a = this._causes[flag];
		return a && a.length > 0;
	}

	constructor() {
		this._causes = {};
		this._flags = 0;
	}

	/**
	 * Retarget based on flags.
	 * @param {string} targ
	 */
	retarget(targ) {
		if ((this.flags & CONFUSED) > 0) {
			if (ConfuseTargets[targ]) return ConfuseTargets[targ];
		} else if ((this.flags & CHARMED) > 0) {
			if (CharmTargets[targ]) return CharmTargets[targ];
		}
		return targ;
	}

	/**
	 * Get cause of a flag being set, or null
	 * if flag not set.
	 * @param {number} flag
	 * @returns {Dot|null}
	 */
	getCause(flag) {
		let a = this._causes[flag];
		return a && a.length > 0 ? a[0] : null;
	}

	/**
	 * Blame each bit-flag in flags on cause.
	 * @param {Dot} cause
	 */
	add(cause) {
		if (!cause) console.warn("no cause: " + cause);

		let flags = cause.flags;
		if (flags === 0) return;

		let f = 1;
		while (f <= flags) {
			if ((flags & f) > 0) this._addCause(f, cause);
			f *= 2;
		}
		this._flags |= flags;
	}

	remove(dot) {
		if (!dot) return;

		let flags = dot.flags;
		let f = 1;

		while (f <= flags) {
			if ((flags & f) > 0) this._rmCause(f, dot);
			f *= 2;
		}
	}

	_rmCause(flag, cause) {
		let a = this._causes[flag];
		if (!a) return;

		let ind = a.indexOf(cause);
		if (ind >= 0) {
			quickSplice(a, ind);
			if (a.length === 0) this.flags ^= flag;
		}
	}

	_addCause(flag, cause) {
		let a = this._causes[flag];
		if (!a) a = this._causes[flag] = [cause];
		else a.push(cause);
	}

	/**
	 * Refresh all state flags from active dots.
	 * @param {Dot[]} dots
	 */
	refresh(dots) {
		this._flags = 0;
		for (const p in this._causes) {
			this._causes[p] = null;
		}

		for (let i = dots.length - 1; i >= 0; i--) {
			const d = dots[i];
			if (d.flags) {
				this.add(d);
			}
		}
	} // refresh()
}
