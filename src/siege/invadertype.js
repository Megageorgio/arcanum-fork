import Game from "@/game";
import GData from "@/items/gdata";
import { defineSimpleProperty } from "@/util/util";

// Class for template information for a type of invader
// For instantiated invaders, see invader.js
export default class InvaderType extends GData {
	get typeName() {
		return "invader";
	}

	toJSON() {
		return { seen: this.seen, locked: this.locked, value: this.value };
	}

	revive(gs) {
		if (!this.locked) gs.siege.addInvaderType(this);
	}

	constructor(vars) {
		super(vars);
		defineSimpleProperty(this, "value");
		this.value = this.value || 0;
		this.appliedMods = [];
	}

	doUnlock(g = Game) {
		if (this.locked === false) return;
		super.doUnlock();
		if (this.locked) return;
		g.state.siege.addInvaderType(this);
	}

	applyMods(...args) {
		super.applyMods(...args);
		Game.state.siege.applyInvaderMods(it => it.template === this.id, ...args);
		this.appliedMods.push(args);
	}

	removeMods(...args) {
		super.removeMods(...args);
		Game.state.siege.removeInvaderMods(it => it.template === this.id, ...args);
	}
}
