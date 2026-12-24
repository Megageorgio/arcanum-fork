import { assignNoFunc, defineSimpleProperty } from "@/util/util";
import { cloneClass } from "@/util/objecty";
import Stat from "@/values/rvals/stat";
import { ParseTarget, ParseDmg, GetTarget, Targets } from "@/values/combatVars";
import { processDot } from "@/values/combatVars";
import { MakeEffectFunc, ParseEffects } from "@/modules/parsing";

const SIMPLE_PROPERTIES = [
	"dot",
	"kind",
	"targetstring",
	"source",
	"targetspec",
	"repeathits",
	"applyinstanced",
	"harmless",
	"potencies",
	"secondaryPotencies",
	"summon",
];

export default class Attack {
	toJSON() {
		return {
			name: this.name,
			damage: this.damage || undefined,
			healing: this.healing || undefined,
			restore: this.restore || undefined,
			tohit: this.tohit || undefined,
			bonus: this.bonus || undefined,
			kind: this.kind,
			hits: this.hits || undefined,
			cure: this.cure || undefined,
			state: this.state || undefined,
			targets: this.targets ?? undefined,
			targetstring: this.targetstring || undefined,
			result: this.result || undefined,
			acquire: this.acquire || undefined,
			id: this.id,
			dot: this.dot,
			repeathits: this.repeathits,
			targetspec: this.targetspec,
			showinstanced: this.showinstanced || undefined,
			potencies: this.potencies,
			secondaryPotencies: this.secondaryPotencies,
			only: this.only,
			nodefense: this.nodefense,
			harmless: this.harmless,
			noLogs: this.noLogs,
			unreflectable: this.unreflectable,
			summon: this.summon,
		};
	}

	get id() {
		return this._id || this._name;
	}
	set id(v) {
		this._id = v;

		if (this._hits) {
			for (let i = this._hits.length - 1; i >= 0; i--) if (!this._hits[i].id) this._hits[i].id = v;
		}
	}

	get name() {
		return this._name;
	}
	set name(v) {
		this._name = v;

		if (this._hits) {
			for (let i = this._hits.length - 1; i >= 0; i--) if (!this._hits[i].name) this._hits[i].name = v;
		}
	}

	/**
	 * @property {string[]} state - states to cure/remove from target.
	 */
	get state() {
		return this._state;
	}
	set state(v) {
		if (typeof v === "string") this._state = v.split(",");
		else this._state = v;
	}

	/**
	 * @property {string[]} cure - states to cure/remove from target.
	 */
	get cure() {
		return this._cure;
	}
	set cure(v) {
		if (typeof v === "string") this._cure = v.split(",");
		else this._cure = v;
	}

	/**
	 * @property {string} targets - target of attack.
	 */
	get targets() {
		return this._targets;
	}
	set targets(v) {
		if (typeof v === "string") {
			this._targetstring = v;
			this._targets = ParseTarget(v);
			if (this._hits) {
				for (let i = this._hits.length - 1; i >= 0; i--)
					if (!this._hits[i].targets) this._hits[i].targets = ParseTarget(v);
				for (let i = this._hits.length - 1; i >= 0; i--)
					if (!this._hits[i].targetstring) this._hits[i].targetstring = v;
			}
		} else {
			this._targetstring = GetTarget(v);
			this._targets = v;
			if (this._hits) {
				for (let i = this._hits.length - 1; i >= 0; i--) if (!this._hits[i].targets) this._hits[i].targets = v;
				for (let i = this._hits.length - 1; i >= 0; i--)
					if (!this._hits[i].targetstring) this._hits[i].targetstring = v;
			}
		}
	}

	/**
	 * @property {Stat} bonus - bonus damage applied by attack.
	 */
	get bonus() {
		return this._bonus;
	}
	set bonus(v) {
		if (this._bonus) {
			this._bonus.set(v);
		} else this._bonus = new Stat(v);
	}

	/**
	 * @property {Range|RValue} damage
	 */
	get damage() {
		return this._damage;
	}
	set damage(v) {
		this._damage = ParseDmg(v);
	}

	/**
	 * @property {Range|RValue} healing
	 */
	get healing() {
		return this._healing;
	}
	set healing(v) {
		this._healing = ParseDmg(v);
	}

	/**
	 * @property {Range|RValue} restore
	 */
	get restore() {
		return this._restore;
	}
	set restore(v) {
		this._restore = ParseDmg(v);
	}

	/**
	 * @property {Object} cure - what does the attack cure?
	 */
	get cure() {
		return this._cure;
	}
	set cure(v) {
		if (!v) return;
		this._cure = v;
		if (!v.count) this._cure.count = 999;
	}
	/**
	 * @property {Attack[]} hits
	 */
	get hits() {
		return this._hits;
	}
	set hits(v) {
		this._hits = v;
		if (!v) return;

		for (let i = v.length - 1; i >= 0; i--) {
			const h = v[i];

			if (!h.id) h.id = this.id;
			if (!h.name) h.name = this.name;
			if (!h.kind) h.kind = this.kind;
			if (!h.potencies) h.potencies = this.potencies;
			if (!h.secondaryPotencies && this.secondaryPotencies) h.secondaryPotencies = this.secondaryPotencies;
			if (h.dot) {
				h.dot.targetstring = h.dot.targets;
				h.dot.damage = ParseDmg(h.dot.damage);
				h.dot.healing = ParseDmg(h.dot.healing);
				h.dot.restore = ParseDmg(h.dot.restore);
			}
			if (h.noLogs == null) h.noLogs = false;
			if (h.unreflectable == null) h.unreflectable = false;
			if (!(h instanceof Attack)) v[i] = new Attack(h, this);
		}
	}

	/**
	 * @type {number}
	 */
	get level() {
		return this._level != null ? this._level : this.source ? this.source.level : undefined;
	}
	set level(v) {
		this._level = v;
	}
	/**
	 * @property {result} result attack changes values of certain properties of target.
	 */
	get result() {
		return this._result;
	}
	set result(v) {
		this._result = ParseEffects(v, MakeEffectFunc);
	}
	/**
	 * @property {acquire} acquire attack changes values of certain properties of player, regardless of target.
	 */
	get acquire() {
		return this._acquire;
	}
	set acquire(v) {
		this._acquire = ParseEffects(v, MakeEffectFunc);
	}

	/**
	 * @property {string} only - target type, name, kind, or tag, which
	 * can be targeted by the attack
	 */
	get only() {
		return this._only;
	}
	set only(v) {
		this._only = typeof v === "string" ? v.split(",") : v;
	}

	/**
	 * Messy, work on dot/state interface.
	 */
	canAttack() {
		return true;
	}

	clone() {
		return cloneClass(this, new Attack());
	}

	constructor(vars = null, source) {
		for (let property of SIMPLE_PROPERTIES) {
			defineSimpleProperty(this, property);
		}
		if (vars) {
			// necessary for sub id/name assignments.
			this.id = vars.id;
			this.name = vars.name;
			this.kind = vars.kind;
			this.potencies = vars.potencies;
			this.secondaryPotencies = vars.secondaryPotencies;
			//cloneClass( vars, this ); // breaks save-reloading.
			assignNoFunc(this, vars);
		}

		if (source) this.source = source;

		this.potencies ??= [];
		this.secondaryPotencies ??= [];

		if (this.dot) this.dot = processDot(this.dot, this);

		this.harmless ??=
			this.targets !== null && this.targets !== undefined && !(this.targets & (Targets.enemy + Targets.fixed));

		this.bonus = this.bonus || 0;
		this.tohit = this.tohit || 0;
		this.noLogs ??= false;
		this.unreflectable ??= false;
	}
}
