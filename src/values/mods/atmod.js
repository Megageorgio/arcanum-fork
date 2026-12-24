import { assign } from "@/util/objecty";
import { IOV } from "@/util/util";
import Mod from "@/values/mods/mod";

const AT_SYM = "?";
const AtRegEx = /^([<>=]|[<>]=)?(-?\d+\.?\d*)?\?(-?\d+\.?\d*)?$/;
const EQ = 1;
const GT = 2;
const LT = 4;
const GTE = GT + EQ;
const LTE = LT + EQ;

/**
 * @property {OPS.EQ}
 * @property {OPS.GT}
 * @property {OPS.LT}
 * @property {OPS.GTE}
 * @property {OPS.LTE}
 */
export const OPS = Object.freeze(
	Object.entries({
		EQ: { op: "=", value: EQ },
		GT: { op: ">", value: GT },
		LT: { op: "<", value: LT },
		GTE: { op: ">=", value: GTE },
		LTE: { op: "<=", value: LTE },
	}).reduce((dict, [key, value]) => {
		dict[key] = value;
		dict[value.op] = value.value;
		dict[value.value] = value.op;
		return dict;
	}, {}),
);

const ParseOp = s => {
	if (s === "=") return EQ;
	else if (s === "<") return LT;
	else if (s === "<=") return LTE;
	else if (s === ">") return GT;

	return GTE;
};

/**
 *
 * @param {string} v
 * @returns {boolean}
 */
export const IsAtMod = v => {
	return AtRegEx.test(v);
};

/**
 * Apply modifier only once, or not at all.
 */
export default class AtMod extends Mod {
	toJSON() {
		return this.at + AT_SYM + this.value;
	}

	/**
	 * @property {number} at = source value at which mod value will be applied.
	 */
	get at() {
		return this._at;
	}
	set at(v) {
		this._at = v;
	}

	/**
	 * @property {number} op - comparison operator to use when testing 'at' value.
	 */
	get op() {
		return this._op;
	}
	set op(v) {
		this._op = v;
	}

	/**
	 * @property {number} count - apply once max.
	 */
	get count() {
		let count = +(super.count || 0);

		switch (this.op) {
			case GTE:
				if (count >= this.at) return 1;
				break;
			case GT:
				if (count > this.at) return 1;
				break;
			case LTE:
				if (count <= this.at) return 1;
				break;
			case LT:
				if (count < this.at) return 1;
				break;
			case EQ:
				if (count == this.at) return 1;
				break;
		}

		return 0;
	}

	maxed() {
		return this.count;
	}

	toString() {
		return this.value + " (once)";
	}

	constructor(vars, id, source) {
		super(0, id, source);

		if (typeof vars === "string") {
			let res = AtRegEx.exec(vars);
			if (res) {
				this.op = ParseOp(res[1]);

				this.at = res[2] ? Number(res[2]) : 1;
				this.value = Number(res[3]) || 0;
			}
		} else if (typeof min === "object") {
			assign(this, vars);
		} else {
			this.op = GTE;
			this.value = Number(vars) || 0;
			console.log("bad AtMod: " + vars);
		}

		if (this.at === null || this.at === undefined) this.at = 1;
	}

	/**
	 *
	 * @param {GameState} gs
	 * @param {*} targ
	 */
	getApply() {
		//if ( this.source && this.source.id === 'breath') console.log('breathe count: ' + this.count + '  value: ' + this.value );
		return this.count ? this.value : 0;
	}

	instantiate(options = {}) {
		const { setCount = IOV.setCount.EXISTS } = options;

		let params = {
			base: this.bonus,
			basePct: this.pctTot,
			at: this.at,
			op: this.op,
		};
		if (setCount === IOV.setCount.TRUE || (setCount === IOV.setCount.EXISTS && this._count != null)) {
			let count = super.count;
			if (super.count == null) params._count = 0;
			else params._count = +count;
		}

		const newMod = new AtMod(params, this.id);
		return newMod;
	}

	instantiate(options = {}) {
		//TODO edit count so that, if specified in constructor, uses that instead of source.
		let clone = new AtMod(null, this.id, this.source);
		clone.at = +this.at;
		clone.value = +this.value;
		clone.op = this.op;
		return clone;
	}
}
