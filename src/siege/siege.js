import Zone from "@/siege/zone";
import { createInvader } from "@/siege/invader";
import InvaderType from "@/siege/invadertype";
import { defineSimpleProperty, defineStatProperty } from "@/util/util";
import Game from "@/game";
import Events, { EVT_INVADER, EVT_RAIDED } from "@/events";
import { randElm } from "@/util/objecty";
import { Changed } from "@/changes";
import Stat from "@/values/rvals/stat";

const BASE_SPAWN_TIME = 60;
const MAX_LEVEL_ADJ = 1;
const MIN_LEVEL_ADJ = -3;
export const DIFFICULTY_ID = "domain_danger";
const MAX_SPAWNS = 5;
const MAX_BODIES = 60;
const SIMPLE_PROPERTIES = ["zones", "invaderTypes", "timeRemaining", "state", "maxLevel", "bodies"];

export default class Siege {
	get spawnTime() {
		return this._spawnTime;
	}
	set spawnTime(v) {
		if (isNaN(+v)) return;
		if (this._spawnTime?.set) this._spawnTime.set(v);
		else this._spawnTime = new Stat(v);
		if (this.spawnTime < this.timeRemaining) this.timeRemaining = +this.spawnTime;
	}

	toJSON() {
		return {
			spawnTime: this.spawnTime,
			timeRemaining: this.timeRemaining,
		};
	}

	revive(gs) {
		this.state = gs;
	}

	constructor(vars) {
		for (let property of SIMPLE_PROPERTIES) defineSimpleProperty(this, property);
		defineStatProperty(this, "maxSpawns");
		if (vars) Object.assign(this, vars);
		this.invaderTypes = this.invaderTypes || [];
		this.zones = this.zones || [];
		this.spawnTime = this.spawnTime || BASE_SPAWN_TIME;
		this.maxSpawns = this.maxSpawns || MAX_SPAWNS;
		this.timeRemaining = this.timeRemaining || this.spawnTime;
		this.state = this.state || null;
		this.maxLevel = this.maxLevel || 0;
		this.bodies = [];
	}

	addZone(zone) {
		if (this.zones.includes(zone)) return false;
		let index = this.zones.findIndex(other => zone.position < other.position);
		this.addZoneAtIndex(zone, index >= 0 ? index : this.zones.length);
	}

	addZoneAtIndex(zone, index) {
		if (this.zones.includes(zone)) return false;
		zone.siege = this;
		this.zones.splice(index, 0, zone);
		this.refreshZoneRanks();
	}

	removeZone(zone) {
		let index = this.zones.indexOf(zone);
		if (index == -1) return false;
		zone.passAllInvaders();
		this.zones.splice(index, 1);
		zone.siege = null;
		this.refreshZoneRanks();
	}

	refreshZoneRanks() {
		for (let i = 0; i < this.zones.length; i++) this.zones[i].rank = i;
	}

	addInvaderType(invaderType) {
		if ((!invaderType) instanceof InvaderType || this.invaderTypes.includes(invaderType)) return false;
		this.invaderTypes.push(invaderType);
		this.maxLevel = Math.max(this.maxLevel, invaderType.level);
	}

	spawnInvader(targLevel = 0, kind = null, isPrimary = true) {
		if (this.invaderTypes.length == 0 || targLevel == 0) return false;

		// Ensure chooseSpawnType receives a low enough target level to actually find something
		const realTarg = Math.min(targLevel, this.maxLevel - MIN_LEVEL_ADJ);

		const spawnType = this.chooseSpawnType(realTarg, kind, isPrimary);
		if (!spawnType) return false;

		// Spawn underlevelled invaders in packs.
		let quantity = 1;
		if (!spawnType.solo && spawnType.level < targLevel) {
			quantity = targLevel - spawnType.level + 1;
		}
		quantity = Math.min(quantity, this.maxSpawns);
		while (quantity-- > 0) {
			this.addInvader(createInvader(this.state, spawnType));
			spawnType.seen = true;
			if (spawnType.spawns) this.spawnFromObject(spawnType.spawns);
		}

		// Spawn a random retinue for exactly on-level invaders.
		if (isPrimary && spawnType.level == targLevel && !spawnType.solo)
			this.spawnInvader(targLevel - 2, spawnType.kind, false);
	}

	chooseSpawnType(targLevel, kind = null, allowSolo = true) {
		const candidates = this.invaderTypes.filter(invader =>
			this.checkEligibleForSpawn(invader, targLevel, kind, allowSolo),
		);
		if (candidates.length == 0) return null;
		return randElm(candidates);
	}

	checkEligibleForSpawn(invader, targLevel, kind = null, allowSolo = true) {
		return (
			invader.level <= targLevel + MAX_LEVEL_ADJ &&
			invader.level >= targLevel + MIN_LEVEL_ADJ &&
			(!kind || invader.kind === kind) &&
			(allowSolo || !invader.solo)
		);
	}

	spawnFromObject(obj) {
		for (let key in obj) {
			if (isNaN(obj[key]) || +obj[key] <= 0) continue;
			let data = this.state.getData(key);
			if (!(data instanceof InvaderType)) continue;
			let count = obj[key];
			if (count > 0) data.seen = true;
			while (count-- > 0) this.addInvader(createInvader(this.state, data));
		}
	}

	getTargetLevel() {
		return this.state.getData(DIFFICULTY_ID).current;
	}

	addInvader(invader) {
		invader.addSiegeMods(Game);
		this.execute(invader.onSpawn);
		this.passInvader(invader, this.zones.length, true);
	}

	passInvader(invader, origin_rank, logArrival = false) {
		if (origin_rank > 0) {
			this.zones[origin_rank - 1].addInvader(invader);
			if (logArrival) Events.emit(EVT_INVADER, invader);
		} else {
			Events.emit(EVT_RAIDED, invader);
			this.execute(invader.onRaid);
			this.addBody("domain", invader);
			invader.removeSiegeMods(Game);
		}
	}

	killInvader(invader) {
		this.execute(invader.onDefeat);
		this.addBody(invader.zone, invader);
		invader.removeSiegeMods(Game);
		invader.removeConditions();
		const type = this.state.getData(invader.template);
		if (!type) return;
		type.value++;
		Changed.add(type);
	}

	restoreMods(g) {
		for (let zone of this.zones) {
			for (let invader of zone.invaders) {
				invader.addSiegeMods(g);
			}
		}
	}

	finalSetup(gs) {
		this.populateZones(gs);
		this.restoreMods(Game);
	}

	populateZones(gs) {
		this.zones = [];
		for (let zone of gs.zones) {
			if (zone.active()) zone.zoneGroup ? this.addZone(zone.zoneGroup) : this.addZone(zone);
			else {
				if (!zone.invaders?.length) continue;
				console.log("WARNING: Discarding invaders from " + zone.id);
				for (let invader of zone.invaders) invader.removeSiegeMods(Game);
				zone.invaders = [];
			}
		}
	}

	update(dt) {
		if (this.invaderTypes.length == 0 && this.zones.length == 0) return;
		for (let zone of this.zones) zone.update(dt);
		this.timeRemaining -= dt;
		if (this.timeRemaining <= 0) {
			this.timeRemaining += this.spawnTime;
			this.spawnInvader(this.getTargetLevel());
		}
	}

	execute(action) {
		if (!action) return;
		if (action.dot) this.state.player.addDot(action.dot);
		if (action.result) Game.applyVars(action.result);
	}

	applyInvaderMods(test, ...args) {
		this.zones.forEach(zone => zone.applyInvaderMods(test, ...args));
	}

	removeInvaderMods(test, ...args) {
		this.zones.forEach(zone => zone.removeInvaderMods(test, ...args));
	}

	addBody(zone, invader) {
		this.bodies.push({ zone, invader });
		if (this.bodies.length < MAX_BODIES) return;
		this.bodies.splice(0, 1);
	}
}
