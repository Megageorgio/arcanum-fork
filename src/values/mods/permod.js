import { assign } from "@/util/objecty";
import { IOV } from "@/util/util";
import Mod from "@/values/mods/mod";

const PER_SYM = ":";
const PerRegEx = /^(\d+\.?\d*)?\:(\d+\.?\d*)?$/;

/**
 *
 * @param {string} v
 * @returns {boolean}
 */
export const IsPerMod = v => {
	return PerRegEx.test(v);
};

/**
 * Apply modifier per quantity of source object.
 */
export default class PerMod extends Mod {
	toJSON() {
		return this.value + PER_SYM + this.per;
	}

	/**
	 * @property {number} count - apply modulus mod once per modulus factor.
	 */
	get count() {
		let count = +(super.count || 0);
		return Math.floor(count / this.per);
	}

	/**
	 * @property {number} per - value applied only once for every per unit
	 * of count.
	 */
	get per() {
		return this._per;
	}
	set per(v) {
		this._per = v;
	}

	toString() {
		return this.value + PER_SYM + this.per;
	}

	constructor(vars, id, source) {
		super(0, id, source);

		if (typeof vars === "number") {
			this.per = vars;
		} else if (typeof vars === "string") {
			let parts = vars.split(PER_SYM);

			if (parts.length === 2) {
				this.value = parts[0] ? Number(parts[0]) : 1;
				this.per = parts[1] ? Number(parts[1]) : 1;
			} else {
				console.warn("bad PerMod: " + vars);
			}
		} else if (typeof vars === "object") {
			assign(this, vars, ["count"]);
			if (vars.count != null) {
				this._count = vars.count;
			}
		} else {
			console.log("bad PerMod: " + vars);
			this.value = Number(vars);
		}

		if (this.value == null) this.value = 1;
		if (this.per == null) this.per = 1;
	}

	/**
	 *
	 * @param {*} gs
	 * @param {*} targ
	 */
	getApply() {
		return this.source && this.source.value % this.per === 0 ? this.count * this.value : 0;
	}

	instantiate() {
		const { setCount = IOV.setCount.EXISTS } = options;

		let params = {
			base: this.bonus,
			basePct: this.pctTot,
			per: this.at,
		};
		if (setCount === IOV.setCount.TRUE || (setCount === IOV.setCount.EXISTS && this._count != null)) {
			let count = super.count;
			if (count == null) params._count = 0;
			else params._count = +count;
		}

		return new PerMod(params, this.id, this.source);
	}
}
