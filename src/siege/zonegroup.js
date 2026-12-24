import GData from "@/items/gdata";
import { clone } from "@/util/objecty";
import { defineSimpleProperty } from "@/util/util";
import { SetModCounts } from "@/items/base";
import Zone from "@/siege/zone";

const SIMPLE_PROPERTIES = ["conditions", "first", "siege", "position", "rank"];

//Essentially acts as an alias for a tagset
//except that it has its own 'first' conditions which apply only to one invader across its zones
//and its own value can be modded directly
export default class ZoneGroup extends GData {
	get tagset() {
		return this._tagset;
	}
	set tagset(v) {
		if (v) {
			v.name = this.name;
			v.hide = this.hide;
		}
		this._tagset = v;
	}

	get invaders() {
		return this.zones.flatMap(zone => zone.invaders);
	}

	get activeZones() {
		if (!this.revived) return [];
		return this.zones.filter(zone => zone.active());
	}

	revive(gs) {
		if (this.zones) this.zones = this.zones.map(zone => gs.getData(zone)).filter(zone => zone instanceof Zone);
		for (let zone of this.zones) {
			zone.addTag(this.id);
			zone.zoneGroup = this;
		}
		this.zones.sort((z1, z2) => z1.position - z2.position);
		this.first = this.findFirst();
		this.revived = true;
	}

	constructor(vars) {
		super(vars);
		for (let prop of SIMPLE_PROPERTIES) defineSimpleProperty(this, prop);

		this.applyingMod = false;
		this.removingMod = false;

		this.position = this.position || 0;
		this.siege = null;
		this.first = null;

		this.conditions = vars.conditions ?? { first: {} };
	}

	findFirst() {
		for (let zone of this.activeZones) {
			if (zone.first) return zone.first;
		}
		return null;
	}

	applyObj(mods, amt, targ, ...args) {
		if (this.removingMod) return;
		if (this.applyingMod) return super.applyObj(mods, amt, targ, ...args);
		if (mods.conditions?.first && targ == this) {
			this.applyingMod = true;
			this.applyMods({ conditions: { first: mods.conditions.first } }, amt, this, ...args);
			this.applyingMod = false;
			mods = clone(mods);
			delete mods.conditions.first;
			SetModCounts(this.conditions, 1);
			this.reapplyConditions();
		}
		if (this.tagset) this.tagset.applyMods(mods, amt, targ, ...args);
	}

	removeMods(mods, targ) {
		if (this.removingMod) return super.removeMods(mods, targ);
		if (mods.conditions?.first) {
			this.removingMod = true;
			this.removeMods({ conditions: { first: mods.conditions.first } });
			this.removingMod = false;
			mods = clone(mods);
			delete mods.conditions.first;
			SetModCounts(this.conditions, 1);
			this.reapplyConditions();
		}
		if (this.tagset) this.tagset.removeMods(mods, targ);
	}

	applyVars(vars, amt = 1) {
		if (vars?.conditions?.first) {
			this.subeffect(this.conditions.first, vars.conditions.first, amt);
			vars = clone(vars);
			delete vars.conditions.first;
			SetModCounts(this.conditions, 1);
			this.reapplyConditions();
		}
		if (this.tagset) this.tagset.applyVars(vars, amt);
	}

	reapplyConditions() {
		this.removeConditions();
		this.applyConditions();
	}

	applyConditions() {
		if (!this.first) return;
		this.first.applyMods(this.conditions.first, 1);
	}

	removeConditions() {
		if (!this.first) return;
		this.first.removeMods(this.conditions.first);
	}

	update(dt) {
		for (let i = 0; i < this.activeZones.length; i++) {
			const zone = this.activeZones[i];
			zone.rank = i;
			zone.update(dt);
		}
		const oldFirst = this.first;
		const newFirst = this.findFirst();
		if (oldFirst == newFirst) return;
		if (oldFirst) this.removeConditions();
		this.first = newFirst;
		if (newFirst) this.applyConditions();
	}

	zoneChanged(g, zone) {
		if (!zone.active()) zone.passAllInvaders();
		if (this.activeZones.length) g.state.siege.addZone(this);
		else g.state.siege.removeZone(this);
	}

	passAllInvaders() {
		for (let i = this.activeZones.length - 1; i >= 0; i--) {
			this.activeZones[i].passAllInvaders();
		}
	}

	applyInvaderMods(test, ...args) {
		this.activeZones.forEach(zone => zone.applyInvaderMods(test, ...args));
	}

	removeInvaderMods(test, ...args) {
		this.activeZones.forEach(zone => zone.removeInvaderMods(test, ...args));
	}

	addInvader(invader) {
		if (this.activeZones.length) this.activeZones[this.activeZones.length - 1].addInvader(invader);
		else this.passInvader(invader);
	}

	passInvader(invader, rank) {
		if (rank > 0) this.activeZones[rank - 1].addInvader(invader);
		else this.siege.passInvader(invader, this.rank);
	}

	killInvader(invader) {
		this.siege.killInvader(invader);
	}
}
