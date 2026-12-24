import Base, { mergeClass } from "../items/base";
import { instanceDamage, ResistCategories, SelectAttack } from "@/values/combatVars";
import Stat from "@/values/rvals/stat";
import Attack from "@/chars/attack";
import Dot from "@/chars/dot";

import {
	NPC,
	getDelay,
	TYP_PCT,
	TYP_STATE,
	FP,
	ATTACK,
	ON_DEATH,
	ON_HIT,
	ON_MISS,
	ON_EXPIRE,
	ON_CONSUME,
	ON_CURE,
	ON_REMOVE,
	ON_SUMMON,
	ON_APPLY,
	DOT_ATTACK_PROPERTIES,
} from "@/values/consts";
import { toStats } from "@/util/dataUtil";
import Events, {
	CHAR_STATE,
	EVT_COMBAT,
	RESISTED,
	CHAR_ACTION,
	STATE_BLOCK,
	TRIGGER_ACTION,
	IS_IMMUNE,
} from "../events";
import States, {
	NO_ATTACK,
	NO_ONCONSUME,
	NO_ONCURE,
	NO_ONDEATH,
	NO_ONEXPIRE,
	NO_ONHIT,
	NO_ONMISS,
	NO_ONREMOVE,
} from "./states";

import { ApplyAction, CalcDamage } from "@/values/combatVars";
import { assignNoFunc, instantiateObj } from "@/util/util";
import { cloneClass, mergeSafe } from "@/util/objecty";
import game from "@/game";

export default class Char {
	get resist() {
		return this._resist;
	}
	set resist(v) {
		this._resist = v;
	}

	get negate() {
		return this._negate;
	}
	set negate(v) {
		this._negate = v;
	}

	/**
	 * @property {number} team - side in combat.
	 */
	get team() {
		return this._team;
	}
	set team(v) {
		this._team = v;
	}

	/**
	 * @alias immunities
	 * @property {object<string,Stat>} immune
	 */
	set immune(v) {
		this.immunities = v;
	}

	/**
	 * @property {.<string,Stat>} immunities
	 */
	get immunities() {
		return this._immunities;
	}
	set immunities(v) {
		if (typeof v === "string") {
			this._immunities = {};
			const a = v.split(",");
			for (const i in a) {
				this.addImmune(a[i]);
			}

			return;
		}

		for (const p in v) {
			const val = v[p];
			if (!(val instanceof Stat)) v[p] = new Stat(val);
		}

		this._immunities = v;
	}

	set vulnerable(v) {
		this.vulnerabilities = v;
	}

	/**
	 * @property {.<string,Stat>} vulnerabilities
	 */
	get vulnerabilities() {
		return this._vulnerabilities;
	}
	set vulnerabilities(v) {
		if (typeof v === "string") {
			this._vulnerabilities = {};
			const a = v.split(",");
			for (const i in a) {
				this.addVulnerable(a[i]);
			}

			return;
		}

		for (const p in v) {
			const val = v[p];
			if (!(val instanceof Stat)) v[p] = new Stat(val);
		}

		this._vulnerabilities = v;
	}

	/**
	 * @property {.<string,Stat>} bonuses - damage bonuses per damage kind.
	 */
	get bonuses() {
		return this._bonuses;
	}
	set bonuses(v) {
		this._bonuses = toStats(v);
	}

	/**
	 * @property {Attack} attack
	 */
	get attack() {
		return this._attack;
	}
	set attack(v) {
		if (Array.isArray(v)) {
			let a = [];
			for (let i = 0; i < v.length; i++) {
				a.push(v[i] instanceof Attack ? v[i] : new Attack(v[i]));
			}

			this._attack = a;
		} else this._attack = v instanceof Attack ? v : new Attack(v);
	}

	get onHit() {
		return this._onHit;
	}
	set onHit(v) {
		if (v === undefined || v === null) return;
		this._onHit = v instanceof Attack ? v : new Attack(v);
	}

	get onMiss() {
		return this._onMiss;
	}
	set onMiss(v) {
		if (v === undefined || v === null) return;
		this._onMiss = v instanceof Attack ? v : new Attack(v);
	}

	get dots() {
		return this._dots;
	}
	set dots(v) {
		const a = [];

		if (v) {
			for (let i = v.length - 1; i >= 0; i--) {
				a.push(v[i] instanceof Dot ? v[i] : new Dot(v[i]));
			}
		}

		this._dots = a;
	}

	/**
	 * Get cause of a state-flag being set.
	 * @param {number} flag
	 */
	getCause(flag) {
		return this._states.getCause(flag);
	}

	hasState(flag) {
		return this._states.has(flag);
	}

	hasDot(checkString) {
		for (let i = this.dots.length - 1; i >= 0; i--) {
			if (this.isDotMatching(this.dots[i], checkString)) {
				return this.dots[i];
			}
		}
		return false;
	}
	hasDotCount(checkString) {
		let count = 0;
		for (let i = this.dots.length - 1; i >= 0; i--) {
			if (this.isDotMatching(this.dots[i], checkString)) {
				count++;
			}
		}
		return count;
	}

	/**
	 * @returns {boolean} canAttack
	 */
	canAttack() {
		return this._states.canAttack();
	}

	canDodge() {
		return this._states.canDodge();
	}

	canCast() {
		return this._states.canCast();
	}

	/**
	 * @property {States} states - current char states. (silenced, paralyzed, etc.)
	 */
	get states() {
		return this._states;
	}
	set states(v) {
		this._states = new States();
	}

	get instanced() {
		return true;
	}
	//set instanced(v) {}

	get regen() {
		return this._regen;
	}
	set regen(v) {
		this._regen = v instanceof Stat ? v : new Stat(v);
	}
	get recharge() {
		return this._recharge;
	}
	set recharge(v) {
		this._recharge = v instanceof Stat ? v : new Stat(v);
	}

	get alive() {
		return this.hp.value > 0;
	}

	/**
	 * @property {Object} context - context for dot mods/effects,
	 * spells.
	 * @todo: allow Player applyMods to work naturally.
	 */
	get context() {
		return this._context;
	}
	set context(v) {
		this._context = v;
	}

	get delay() {
		return getDelay(this.speed);
	} //pure getter for turn delay

	constructor(vars) {
		if (vars) {
			this.id = vars.id; // useful for debugging.
			assignNoFunc(this, vars);
		}

		this.type = NPC;

		this._states = new States();
		this.immunities = this.immunities || {};
		this.vulnerabilities = this.vulnerabilities || {};
		this._resist = this._resist || {};
		this._negate = this._negate || {};
		this.restitems = [];
		if (!this.bonuses) this.bonuses = {};

		/**
		 * @property {Object[]} dots - timed/ongoing effects.
		 */
		if (!this.dots) this._dots = [];

		/**
		 * @property {number} timer
		 */
		this.timer = this.timer || 0;
	}

	/**
	 * Revive from data after Game state restored.
	 * @param {GameState} gs
	 */
	revive(gs) {
		//this._states.refresh(this._dots);
	}

	reviveDots(gs) {
		for (let i = this.dots.length - 1; i >= 0; i--) {
			this.dots[i].revive(gs);
			this._states.add(this._dots[i]);
		}
	}

	/**
	 * Use char state ( charmed, rage, etc ) to change the a default action target.
	 * to new target type.
	 * @param {?string} targ - type of target, ally, enemy, self etc.
	 * @returns {string} - new target based on char state.
	 */
	retarget(targ) {
		return this._states.retarget(targ);
	}

	/**
	 * Checks if a given dot can be identified by a supplied string
	 * @param {Object} dot - dot to check.
	 * @param {String} checkString - what to check for.
	 * @returns {bool} - is the dot matching?
	 */
	isDotMatching(dot, checkString) {
		return dot.id === checkString || dot.kind === checkString || dot.hasTag(checkString);
	}
	/**
	 * Cure dot with the given state.
	 * @param {string||string[]} state
	 * @param {int} count How many fitting dots to cure. If states is an array cures that many of each.
	 */
	cure(state, count = 999, consume = false, source) {
		if (Array.isArray(state)) {
			for (let i = state.length - 1; i >= 0; i--) {
				this.cure(state[i], count, consume, source);
			}
			return;
		}
		let cured = 0;
		for (let i = this.dots.length - 1; i >= 0; i--) {
			const dot = this.dots[i];
			const consumeAction = consume ? ON_CONSUME : ON_CURE;
			const actionBlocker = consume ? NO_ONCONSUME : NO_ONCURE;
			let conditionalAction = null;
			if (this.isDotMatching(dot, state)) {
				if (dot.dotcondition) conditionalAction = this.getConditionAction(dot);
				if (conditionalAction) {
					if (conditionalAction[consumeAction] && !this.getCause(actionBlocker)) {
						this.emitAction(conditionalAction, consumeAction, source);
					}
				}
				if (dot[consumeAction] && !this.getCause(actionBlocker)) {
					this.emitAction(dot, consumeAction, source);
				}
				this.rmDot(i, source);
				if (++cured >= count) return;
			}
		}
	}
	emitAction(emitter, action, source = null) {
		Events.emit(TRIGGER_ACTION, emitter[action], this.context, source);
	}
	/**
	 * try casting spell from player spelllist.
	 * @returns {?GData}
	 */
	tryCast(blockArr) {
		return this.spells ? this.spells.nextUsable(this.context, blockArr) : null;
	}

	/**
	 * Called once game actually begins. Dot-mods can't be applied
	 * before game start because they can trigger game functions.
	 */
	begin() {}

	/**
	 * Base item of dot.
	 * @param {Dot|object|Array} dot
	 * @param {?object} source
	 * @param {number} duration - duration override
	 * @param {?object} applier - whoever applied the dot if any
	 */
	addDot(dot, source, duration = 0, applier = null) {
		if (Array.isArray(dot)) {
			return dot.forEach(v => this.addDot(v, source, duration, applier));
		}
		let id = dot;
		let base = dot;
		if (typeof dot === "string") {
			dot = this.context.state.getData(dot);
			if (!dot) return;
		}

		if (!duration && !isNaN(dot.duration)) duration = +dot.duration;

		let mod = dot.mod;
		dot = cloneClass(dot);
		if (mod) dot.mod = instantiateObj(mod, { setCount: false });

		if (applier) dot.applier = applier;

		if (base instanceof Object) {
			id = base.id;
			let orig = this.context.state.getData(id);
			if (orig && orig.type === TYP_STATE) this.mergeDot(dot, orig);
			//Repeated, just in case dot didnt set duration and original has a modded duration
			if (!duration && !isNaN(dot.duration)) duration = +dot.duration;
		}

		if (dot[TYP_PCT] && !dot[TYP_PCT].roll()) {
			return;
		}

		// In case the getData dot doesn't have an id
		if (!dot.id && typeof id === "string") dot.id = id;

		if (!id) {
			id = dot.id = source ? "dot_" + (source.recipe || source.id || source.name.replace(" ", "_")) : null;
		}

		if (!id || !dot.id) {
			console.warn("No DoT ID", this.id, dot);
			return;
		}
		if (dot.tags) {
			let dottags = dot.tags;
			if (typeof dottags === "string") dottags = dottags.split(",").map(t => t.trim());
			for (let tag of dottags) {
				if (this.checkNegate(tag)) return;
				tag = tag.replace("t_", "");
				if (this.checkNegate(tag)) return;
			}
		}
		if (this.checkNegate(dot.kind || id)) return;

		let level = dot.level || (source ? source.level || 0 : 0);
		let tags = Array.isArray(dot.tags) ? dot.tags : dot.tags ? dot.tags?.split(",") : [];
		let checkTags;

		if (dot._tags) {
			if (Array.isArray(dot._tags) && dot.tags !== dot._tags) {
				dot._tags.forEach(t => {
					if (!tags.includes(t)) tags.push(t);
				});
			}
			delete dot._tags;
		}

		tags = tags.filter(t => t !== "state");
		dot.tags = tags;

		if (dot.checkTags != null) {
			checkTags = Array.isArray(dot.checkTags) ? dot.checkTags : dot.checkTags ? dot.checkTags?.split(",") : [];

			if (dot._checkTags) {
				if (Array.isArray(dot._checkTags) && dot.checkTags !== dot._checkTags) {
					dot._checkTags.forEach(t => {
						if (!checkTags.includes(t)) checkTags.push(t);
					});
				}
				delete dot._checkTags;
			}
			dot.checkTags = checkTags;
		} else {
			checkTags = tags;
		}

		let matchingDot = null;
		let clashingDots = [];
		for (let appliedDot of this.dots) {
			if (appliedDot.id === id) {
				matchingDot = appliedDot;
				break;
			}
			//we check if any of our checkTags match any of the opposing DoT's tags, in which case, we are in opposition.
			if (checkTags.find(t => appliedDot.tags.includes(t))) {
				clashingDots.push(appliedDot);
				continue;
			}
			//we check if any of the OTHER dots checkTags match OUR tags - if they do, we would also be clashing.
			let opposingCheckTags = appliedDot.checkTags ?? appliedDot.tags;
			if (opposingCheckTags.find(t => tags.includes(t))) {
				clashingDots.push(appliedDot);
				continue;
			}
		}

		if (matchingDot && clashingDots.length) {
			console.warn("matching dot found alongside clashing dots", matchingDot, clashingDots);
		}

		if (matchingDot) {
			if (dot.extend) {
				matchingDot.extend(duration);
				return;
			} else {
				this.removeDot(matchingDot, null, true);
			}
		} else if (clashingDots.length) {
			if (clashingDots.find(d => d.level > level)) {
				// If an existing dot with a clashing tag is a higher level than the dot currently being applied
				return;
			}
			clashingDots.forEach(d => this.removeDot(d, null, true));
		}
		/*
		let existingDot = this.dots.find(d => d.id === id || d.tags.find(t => tags.includes(t)));

		if (existingDot != null) {
			if (existingDot.id === id) {
				existingDot.extend(duration);
				return;
			}

			if (existingDot.level <= level) {
				this.removeDot(existingDot);
			} else {
				return;
			}
		}
		*/

		this.instantiateDotValues(dot);
		if (dot.conditional?.onSuccess) this.instantiateDotValues(dot.conditional.onSuccess);
		if (dot.conditional?.onFailure) this.instantiateDotValues(dot.conditional.onFailure);

		if (!(dot instanceof Dot)) {
			dot = new Dot(dot, source); //Game.state.mkDot( dot, source, duration );
			if (dot.duration != duration) dot.duration = duration;
		}

		if (dot.applyinstanced) {
			dot = this.instanceDot(dot, dot.applier);
		}

		if (dot.onApply) {
			this.emitAction(dot, ON_APPLY, this);
		}

		this.applyDot(dot);
	}

	instantiateDotValues(dot) {
		if (dot.damage?.instantiate instanceof Function) dot.damage = dot.damage.instantiate();
		if (dot.healing?.instantiate instanceof Function) dot.healing = dot.healing.instantiate();
		if (dot.restore?.instantiate instanceof Function) dot.restore = dot.restore.instantiate();
	}
	/**
	 * Merge state or dot into this one.
	 * @param {object} dot
	 * @param {Dot} st
	 */
	mergeDot(dot, st) {
		mergeSafe(dot, st);
		dot.name = dot.name;
		dot.flags = dot.flags | st.flags;
		dot.adj = dot.adj || st.adj;
	}

	applyDot(dot) {
		this._states.add(dot);
		this.dots.push(dot);

		if (dot.mod) this.context.applyMods(dot.mod);
		if (dot.flags) Events.emit(CHAR_STATE, this, dot);
	}

	removeDot(dot, source = null, noremove = false) {
		let id = dot.id;
		this.rmDot(
			this.dots.findIndex(d => d.id === id),
			source,
			noremove,
		);
	}

	/**
	 * Remove dot by index.
	 * @param {number} i
	 */
	rmDot(i, source = null, noremove = false) {
		if (i < 0) return;

		const dot = this.dots[i];
		if (!noremove) {
			let conditionalAction = null;
			if (dot.dotcondition) conditionalAction = this.getConditionAction(dot);
			if (conditionalAction) {
				if (conditionalAction.onRemove && !this.getCause(NO_ONREMOVE)) {
					this.emitAction(conditionalAction, ON_REMOVE, source);
				}
			}
			if (dot.onRemove && !this.getCause(NO_ONREMOVE)) {
				this.emitAction(dot, ON_REMOVE, source);
			}
		}
		this.dots.splice(i, 1);

		if (dot.mod) this.context.removeMods(dot.mod);
		if (dot.flags) this._states.remove(dot);
	}

	/**
	 * Perform update effects.
	 * @param {number} dt - elapsed time.
	 */
	update(dt) {
		if (this.regen) this.hp += this.regen * dt;
		if (this.recharge) this.barrier += this.recharge * dt;
		if (!game.state.explore.running && this.id === "player") {
			// it's possible for this state to exist while combat is processed, and this is not relevant to anyone who isn't a player anyway
			for (let a of this.restitems) {
				a.amount(
					a.restrate.getApply({
						[FP.CONTEXT]: this.context,
						[FP.GDATA]: this.context.gdata,
						[FP.ITEM]: a,
						[FP.ACTOR]: this,
						[FP.TARGET]: this,
					}) * dt,
				);
			}
		}
		const dots = this.dots;

		for (let i = dots.length - 1; i >= 0; i--) {
			const dot = dots[i];
			let conditionalAction = null;
			if (dot.dotcondition) conditionalAction = this.getConditionAction(dot);
			let fulltick = dot.tick(dt);
			let removedot = false;
			if (conditionalAction) {
				removedot ||= this.doDot(conditionalAction, dt, fulltick);
			}
			removedot ||= this.doDot(dot, dt, fulltick);

			if ((dot.duration <= dt && !dot.perm && fulltick) || removedot) {
				this.rmDot(i, this);
			}
		}
	}
	getConditionAction(dot) {
		dot.conditionstatus = dot.dotcondition.getApply({
			[FP.CONTEXT]: this.context,
			[FP.GDATA]: this.context.gdata,
			[FP.ITEM]: dot,
			[FP.ACTOR]: dot.applier,
			[FP.TARGET]: this,
		});
		dot.conditionaction = dot.conditionstatus ? dot.conditional.onSuccess : dot.conditional.onFailure;
		return dot.conditionaction;
	}
	doDot(dot, dt, fulltick) {
		if (dot.effect) this.context.applyVars(dot.effect, dt, 1, dot.applier, this);

		if (!fulltick) return;

		if (dot.summon) this.context.summon(dot.summon, this);

		if (dot.damage || dot.cure || dot.healing || dot.restore) ApplyAction(this, dot, dot.applier);

		if (dot.attack) {
			this.emitAction(dot, ATTACK);
		}

		if (dot.duration <= dt && !dot.perm) {
			if (dot.onExpire && !this.getCause(NO_ONEXPIRE)) {
				this.emitAction(dot, ON_EXPIRE, this);
			}
		}

		if (dot.removedot) return true;
		return false;
	}

	/**
	 * Get Combat action.
	 * @param {number} dt
	 */
	combat(dt) {
		if (!this.alive) return;

		this.timer -= dt;

		if (this.timer <= 0) {
			this.timer += getDelay(this.speed);
			let cantripsArr = [];
			for (let i = this.spells ? this.castAmt(this.chaincast) : 0; i > 0; i--) {
				const s = this.tryCast(cantripsArr);
				if (!s) break;
				if (s && s.freeaction) {
					i++;
					cantripsArr.push(s); //if spell is tagged as free action it does not use up a cast, but no more than once a turn
				}
				if (s.caststoppers) {
					let a;
					for (const b of s.caststoppers) {
						a = this.getCause(b);
						if (a) break;
					}
					if (a) {
						Events.emit(STATE_BLOCK, this, a);
						continue;
					}
				}

				let logged = false;
				if (s.attack || s.action) {
					Events.emit(CHAR_ACTION, s, this.context);
					logged = true;
				}
				if (s.mod) {
					this.context.applyMods(s.mod);
					if (!logged) {
						Events.emit(EVT_COMBAT, this.name + " uses " + s.name);
						logged = true;
					}
				}
				if (s.create) this.context.create(s.create);
				if (s.summon) this.context.summon(s.summon, this);
				if (s.result) {
					if (!logged) {
						Events.emit(EVT_COMBAT, this.name + " uses " + s.name);
						logged = true;
					}
					this.context.applyVars(s.result, 1);
				}
				if (s.dot) {
					if (!logged) {
						Events.emit(EVT_COMBAT, this.name + " uses " + s.name);
						logged = true;
					}
					this.context.self.addDot(s.dot, s, null, this);
				}
			}
			let blocked = this.getCause(NO_ATTACK);
			if (blocked) return blocked;
			let atkarr = [];
			for (let i = this.castAmt(this.chainhit); i > 0; i--) {
				atkarr.push(SelectAttack(this.attack));
			}
			return atkarr;
		}
	}

	/**
	 * Get bonus damage for the damage type.
	 * @param {string} kind
	 * @returns {number}
	 */
	getBonus(kind) {
		return this.bonuses[kind] || 0;
	}

	hasStatus(stat) {
		return this.states[stat] > 0;
	}
	isImmune(kind) {
		if (this.immunities.all > 0) return !this.vulnerabilities[kind];
		return this.immunities[kind] > 0;
	}

	/**
	 * @returns {number} tohit.
	 */
	getHit() {
		return this.tohit.valueOf();
	}

	/**
	 * Checks if a given status is immune to or negated.
	 * @param {string} negid id of a negation to check against
	 * @returns {boolean}
	 */
	checkNegate(negationId) {
		if (this.isImmune(negationId)) {
			Events.emit(IS_IMMUNE, this, negationId);
			return true;
		}
		if (this.rollNegate(negationId)) {
			Events.emit(RESISTED, this, negationId);
			return true;
		}
		return false;
	}

	/**
	 * Perform a resistance roll for a damage/dot kind.
	 * @param {string} kind
	 * @returns {boolean}
	 */
	rollNegate(kind) {
		let res = this.negate[kind] || 0;
		return res > 100 * Math.random();
	}

	/**
	 *
	 * @param {string} kind
	 * @returns {number} 1-based damage multiplier.
	 */
	getResistMultiplier(kind) {
		let res = this._resist[kind] || 0;
		res += this._resist.all || 0;
		let secondary = ResistCategories[kind];
		if (secondary) res += this._resist[secondary] || 0;
		return res > 0 ? 50 / (50 + res) : 2 - 50 / (50 - res);
	}

	/**
	 *
	 * @returns {number} 1-based damage multiplier.
	 */
	getDefenseMultiplier() {
		let def = this.defense || 0;
		return def > 0 ? 100 / (100 + def) : 2 - 100 / (100 - def);
	}

	getDodgeChance(tohit = 0) {
		tohit = Math.max(tohit, -50);
		let dodge = this.dodge || 0;
		return dodge > 0 ? dodge / (100 + dodge + tohit) : 0;
	}

	addStatus(stat) {
		this.states[stat] = this.states[stat] ? this.states[stat] + 1 : 1;
	}

	removeStatus(stat) {
		this.states[stat] = this.states[stat] ? this.states[stat] - 1 : 0;
	}

	/**
	 *
	 * @param {string} kind
	 */
	addImmune(kind) {
		this.immunities[kind] = this.immunities[kind] ? this.immunities[kind] + 1 : 1;
	}

	/**
	 *
	 * @param {string} kind
	 */
	removeImmune(kind) {
		this.immunities[kind] = this.immunities[kind] ? this.immunities[kind] - 1 : 0;
	}

	addVulnerable(kind) {
		this.vulnerabilities[kind] = this.vulnerabilities[kind] ? this.vulnerabilities[kind] + 1 : 1;
	}
	removeVulnerable(kind) {
		this.vulnerabilities[kind] = this.vulnerabilities[kind] ? this.vulnerabilities[kind] - 1 : 0;
	}

	castAmt(casts) {
		return Math.floor(casts) + (Math.random() < casts - Math.floor(casts));
	}

	instanceDot(dot, applier) {
		dot.damage = CalcDamage(dot.damage, dot, applier, this);
		dot.healing = CalcDamage(dot.healing, dot, applier, this);
		dot.restore = CalcDamage(dot.restore, dot, applier, this);
		dot.showinstanced = true;
		if (dot.conditional?.onSuccess) this.instanceDot(dot.conditional.onSuccess);
		if (dot.conditional?.onFailure) this.instanceDot(dot.conditional.onFailure);
		for (let property of DOT_ATTACK_PROPERTIES) {
			if (dot[property]) {
				dot[property] = this.instanceDotAttack(dot[property], applier);
			}
		}
		return dot;
	}

	instanceDotAttack(attack, applier) {
		if (Array.isArray(attack)) {
			for (let i = attack.length - 1; i >= 0; i--) {
				attack[i] = instanceDamage(attack[i], applier, this);
				if (attack[i].dot) attack[i].dot = this.instanceDot(attack[i].dot, applier);
				if (attack[i].hits) {
					for (let b = attack[i].hits.length - 1; b >= 0; b--) {
						attack[i].hits[b] = instanceDamage(attack[i].hits[b], applier, this);
						if (attack[i].hits[b].dot)
							attack[i].hits[b].dot = this.instanceDot(attack[i].hits[b].dot, applier);
					}
				}
			}
		} else {
			attack = instanceDamage(attack, applier, this);
			if (attack.dot) attack.dot = this.instanceDot(attack.dot, applier);
			if (attack.hits) {
				for (let b = attack.hits.length - 1; b >= 0; b--) {
					attack.hits[b] = instanceDamage(attack.hits[b], applier, this);
					if (attack.hits[b].dot) attack.hits[b].dot = this.instanceDot(attack.hits[b].dot, applier);
				}
			}
		}

		return attack;
	}
	deathThroes() {
		if (!this.getCause(NO_ONDEATH)) {
			if (this.onDeath) this.emitAction(this, ON_DEATH);
			const dots = this.dots;
			for (let i = dots.length - 1; i >= 0; i--) {
				const dot = dots[i];
				if (dot.onDeath) this.emitAction(dot, ON_DEATH);
				if (dot.conditionaction) {
					this.emitAction(dot.conditionaction, ON_DEATH);
				}
			}
		}
	}
	openingAction() {
		if (this.onSummon) this.emitAction(this, ON_SUMMON);
	}
	getThornAttack(dmg) {
		if (this.thornAttack == null) {
			this.thornAttack = new Attack({
				name: "thorns",
				kind: "thorns",
				harmless: true,
				unreflectable: true,
				targets: "fixed",
				potencies: [],
			});
		}
		this.thornAttack.damage = dmg;
		return this.thornAttack;
	}
	getReflectAttack(dmg) {
		if (this.reflectAttack == null) {
			this.reflectAttack = new Attack({
				name: "reflect",
				kind: "thorns",
				harmless: true,
				unreflectable: true,
				targets: "fixed",
				potencies: [],
			});
		}
		this.reflectAttack.damage = dmg;
		return this.reflectAttack;
	}
	retaliate(attacker, hit = false) {
		const dots = this.dots;
		if (this.getCause(hit ? NO_ONHIT : NO_ONMISS)) return;
		const actionId = hit ? ON_HIT : ON_MISS;

		this.emitRetaliation(attacker, this[actionId]);
		for (let i = dots.length - 1; i >= 0; i--) {
			const dot = dots[i];
			this.emitRetaliation(attacker, dot[actionId]);
			this.emitRetaliation(attacker, dot.conditionaction?.[actionId]);
		}
	}
	emitRetaliation(attacker, action) {
		if (!action) return;
		Events.emit(TRIGGER_ACTION, action, this.context, attacker);
	}
}

mergeClass(Char, Base);
