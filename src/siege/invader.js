import { defineStatProperty, defineSimpleProperty, setIds } from "@/util/util";
import { OBSTACLE_TYPES, ATTRITION_TYPES } from "@/siege/zone";
import MaxStat from "@/values/maxStat";
import Range from "@/values/range";
import Base, { mergeClass, SetModCounts } from "@/items/base";
import { clone } from "@/util/objecty";

const INVADERTYPE_PROPS = [
	"name",
	"onRaid",
	"onDefeat",
	"tags",
	"kind",
	"level",
	"desc",
	"extdesc",
	"flavor",
	"conditions",
	"siegemod",
];
const OWN_PROPS = ["progress", "currentObstacle"];

const SIMPLE_PROPERTIES = [
	"zone",
	"name",
	"progress",
	"rates",
	"resilience",
	"onRaid",
	"onDefeat",
	"currentObstacle",
	"conditions",
	"siegemod",
	"attrition",
	"appliedConditions",
];

export function createInvader(gs, template) {
	const invader = new Invader(template);
	invader.id = gs.nextId(invader.template);
	if (invader.conditions) setIds(invader.conditions, invader.id + ".conditions");
	if (invader.siegemod) setIds(invader.siegemod, invader.id + ".siegemod");
	return invader;
}

// Class for individual instanced invaders, typically progressing through a siege
// For invader data, see invadertype.js
export default class Invader {
	toJSON() {
		const jsonObject = {
			template: this.template,
			resilience: this.resilience,
		};
		for (let prop of OWN_PROPS) jsonObject[prop] = this[prop];
		return jsonObject;
	}

	static revive(gs, savedInvader) {
		let type = gs.getData(savedInvader.template);
		if (!type) return null;
		let newInvader = createInvader(gs, type);
		for (let prop of OWN_PROPS) newInvader[prop] = savedInvader[prop];
		for (let attrition of ATTRITION_TYPES) {
			const savedSubResilience = savedInvader.resilience?.["_" + attrition];
			let savedMax = 0;
			let savedVal = 0;
			if (!isNaN(+savedSubResilience)) savedMax = savedVal = +savedSubResilience;
			else if (savedSubResilience.max && savedSubResilience.v) {
				savedMax = savedSubResilience.max;
				savedVal = savedSubResilience.v;
			}
			if (savedMax == +newInvader.resilience[attrition].max) {
				newInvader.resilience[attrition].value = savedVal;
			}
		}
		return newInvader;
	}

	toString() {
		return this.name;
	}

	constructor(vars) {
		this.template = vars.id;
		for (let property of SIMPLE_PROPERTIES) defineSimpleProperty(this, property);
		this.progress = 0;
		this.rates = {};
		this.resilience = {};
		this.attrition = clone(this.attrition || {});

		for (let type of ATTRITION_TYPES) {
			defineStatProperty(this.resilience, type, MaxStat);
			this.resilience[type] = vars.resilience?.[type] || -1;
			defineStatProperty(this.attrition, type, Range);
			this.attrition[type] = vars.attrition?.[type] || 0;
		}

		for (let type of OBSTACLE_TYPES) {
			defineStatProperty(this.rates, type, Range);
			this.rates[type] = vars.rates?.[type] || new Range(-1);
		}

		for (let prop of INVADERTYPE_PROPS) {
			if (vars[prop]) this[prop] = vars[prop];
		}

		this.name = this.name || "";
		this.zone = null;
		this.onRaid = this.onRaid || null;
		this.onDefeat = this.onDefeat || null;
		this.currentObstacle = this.currentObstacle || null;
		this.type = "invader";
		this.value = 1;
		this.conditions = clone(this.conditions || {});
		this.siegemod = clone(this.siegemod || {});
		SetModCounts(this.conditions, 1);
		SetModCounts(this.siegemod, 1);
		if (vars.appliedMods?.length) {
			for (let modArray of vars.appliedMods) {
				this.applyMods(...modArray);
			}
		}
		this.appliedConditions = new Set();
	}

	arriveAt(zone) {
		this.zone = zone;
		this.currentObstacle = zone.obstacle;
		this.progress = 0;
	}

	leave() {
		this.zone = null;
	}

	update(dt) {
		for (let type of ATTRITION_TYPES) {
			if (this.resilience[type].max > 0) this.resilience[type] -= this.attrition[type] * dt;
		}
		if (this.rates[this.currentObstacle].max <= 0) return;
		this.progress += this.rates[this.currentObstacle].value * dt;
		return true;
	}

	aheadOf(competitor) {
		if (!(competitor instanceof Invader) || !(this.zone.id === competitor?.zone?.id)) return null;
		return this.progress > competitor.progress;
	}

	checkComplete() {
		return this.rates[this.currentObstacle].max <= 0 || this.progress > this.zone.length;
	}

	checkDead() {
		for (let type of ATTRITION_TYPES) {
			if (this.resilience[type].max <= 0) continue;
			if (this.resilience[type] <= 0) return true;
		}
		return false;
	}

	addSiegeMods(g) {
		g.applyMods(this.siegemod);
	}

	removeSiegeMods(g) {
		g.removeMods(this.siegemod);
	}

	receiveConditions(condition, count) {
		this.appliedConditions.add(condition);
		this.applyMods(condition, count);
	}

	discardConditions(condition) {
		this.appliedConditions.delete(condition);
		this.removeMods(condition);
	}

	applyConditions(target = this.zone?.invaders) {
		this.zone?.applyConditions(target, this.conditions);
	}

	removeConditions(target = this.zone?.invaders) {
		this.zone?.removeConditions(target, this.conditions);
	}

	reapplyConditions(target = this.zone?.invaders) {
		this.zone?.removeConditions(target, this.conditions);
		this.zone?.applyConditions(target, this.conditions);
	}
}

mergeClass(Invader, Base);
