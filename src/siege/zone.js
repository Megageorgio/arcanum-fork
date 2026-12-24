import Invader from "@/siege/invader";
import { SetModCounts } from "@/items/base";
import { defineSimpleProperty } from "@/util/util";
import GData from "@/items/gdata";

export const ATTRITION_TYPES = ["morale", "health"];
export const OBSTACLE_TYPES = ["travel", "battle"];
const SIMPLE_PROPERTIES = ["position", "rank", "siege", "invaders", "zoneGroup"];
export default class Zone extends GData {
	get conditions() {
		return this._conditions;
	}
	set conditions(v) {
		this._conditions = v;
		SetModCounts(this._conditions, 1);
	}

	get parent() {
		return this.zoneGroup || this.siege;
	}

	toJSON() {
		return {
			invaders: this.invaders.map(invader => invader.toJSON()),
			locked: this.locked,
		};
	}

	revive(gs) {
		this.invaders = this.invaders.map(invader => Invader.revive(gs, invader)).filter(invader => invader);
		for (let invader of this.invaders) invader.zone = this;
		this.applyConditions(this.invaders);
		for (let invader of this.invaders) {
			invader.applyConditions();
		}
	}

	constructor(vars) {
		super(vars);
		for (let property of SIMPLE_PROPERTIES) defineSimpleProperty(this, property);

		this.position = this.position || 0;
		this.rank = this.rank || 0;
		this.siege = this.siege || null;
		this.invaders = this.invaders || [];
		this.obstacle = this.obstacle || OBSTACLE_TYPES[0];
		this.length = this.length || 0;
		this.first = null;
		this.max = 1;
		this.zoneGroup = this.zoneGroup || null;
		this.addTag("t_" + this.obstacle + "_zone");
		SetModCounts(this.conditions, 1);
	}

	update(dt) {
		let newFirst = null;
		for (let invader of this.invaders) {
			invader.update(dt);
			if (invader.checkDead()) {
				this.parent.killInvader(invader);
				this.removeInvader(invader);
				continue;
			}
			if (invader.checkComplete()) {
				this.removeInvader(invader);
				this.parent.passInvader(invader, this.rank);
				continue;
			}
			if (!newFirst || invader.aheadOf(newFirst)) newFirst = invader;
		}
		if (newFirst != this.first) {
			const oldFirst = this.first;
			if (oldFirst) this.removeConditions(oldFirst);
			this.first = newFirst;
			if (oldFirst) this.applyConditions(oldFirst);
			if (newFirst) this.reapplyConditions(newFirst);
		}
	}

	active() {
		return this.value > 0 && this.canUse() && this.length > 0;
	}

	addInvader(invader) {
		invader.arriveAt(this);
		if (invader.rates[this.obstacle].max <= 0) return this.parent.passInvader(invader, this.rank);
		this.applyConditions(invader);
		for (let otherInvader of this.invaders) otherInvader.applyConditions(invader);
		this.invaders.push(invader);
		invader.applyConditions();
	}

	removeInvader(invader) {
		if (!this.invaders.includes(invader)) return false;
		invader.removeConditions();
		this.invaders.splice(this.invaders.indexOf(invader), 1);
		if (this.first == invader) this.first = null;
		invader.leave();
		for (let otherInvader of this.invaders) otherInvader.removeConditions(invader);
		this.removeConditions(invader);
	}

	passAllInvaders() {
		for (let invader of this.invaders.slice()) {
			this.removeInvader(invader);
			this.parent.passInvader(invader, this.rank);
		}
	}

	changed(g, count) {
		super.changed(g, count);
		if (this.zoneGroup) return this.zoneGroup.zoneChanged(g, this);
		if (!this.active()) g.state.siege.removeZone(this);
		if (this.active()) g.state.siege.addZone(this);
	}

	changedByZero(g) {
		if (this.zoneGroup) return this.zoneGroup.zoneChanged(g, this);
		if (!this.active()) g.state.siege.removeZone(this);
		if (this.active()) g.state.siege.addZone(this);
	}

	applyMods(mods, amt, targ, ...args) {
		super.applyMods(mods, amt, targ, ...args);
		if (mods.conditions) {
			SetModCounts(this.conditions, 1);
			this.reapplyConditions();
		}
	}

	applyObj(mods, amt, targ, ...args) {
		super.applyObj(mods, amt, targ, ...args);
		if (mods.conditions) {
			SetModCounts(this.conditions, 1);
			this.reapplyConditions();
		}
	}

	removeMods(mods, targ) {
		super.removeMods(mods, targ);
		if (targ == this.conditions) this.reapplyConditions();
	}

	applyVars(vars, amt = 1) {
		super.applyVars(vars, amt);
		if (typeof vars === "object" && vars.conditions) {
			SetModCounts(this.conditions, 1);
			this.reapplyConditions();
		}
	}

	reapplyConditions(target = this.invaders) {
		this.removeConditions(target);
		this.applyConditions(target);
	}

	applyConditions(invader, conditions = this.conditions) {
		if (invader instanceof Array) {
			for (let inv of invader) this.applyConditions(inv, conditions);
			return;
		}
		for (let conditionTarget in conditions) {
			if (
				invader.template === conditionTarget ||
				invader.hasTag(conditionTarget) ||
				(conditionTarget === "first" && invader == this.first)
			)
				invader.receiveConditions(conditions[conditionTarget], 1);
		}
	}

	removeConditions(invader, conditions = this.conditions) {
		if (invader instanceof Array) {
			for (let inv of invader) this.removeConditions(inv, conditions);
			return;
		}
		for (let conditionTarget in conditions) {
			if (
				invader.template === conditionTarget ||
				invader.hasTag(conditionTarget) ||
				(conditionTarget === "first" && invader == this.first)
			)
				invader.discardConditions(conditions[conditionTarget]);
		}
	}

	applyInvaderMods(test, ...args) {
		for (let invader of this.invaders) if (test(invader)) invader.applyMods(...args);
	}

	removeInvaderMods(test, ...args) {
		for (let invader of this.invaders) if (test(invader)) invader.removeMods(...args);
	}

	maxed() {
		return false;
	}
}
