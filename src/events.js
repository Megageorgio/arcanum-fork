import Emitter from "eventemitter3";
import { uppercase } from "@/util/util";
import { TYP_PCT, EVENT } from "@/values/consts";
import { precise } from "@/util/format";

/**
 * @const {Emitter} events - emitter for in-game events.
 */
const events = new Emitter();

/**
 * @const {Emitter} sys - emitter for system-level events.
 * (save,load,gameLoaded, etc.)
 */
const sys = new Emitter();

export const EVT_COMBAT = "combat";

/**
 * @event COMBAT_HIT (Char,number,attackName)
 */
export const COMBAT_HIT = "char_hit";

/**
 * Generic game event.
 */
const EVT_EVENT = "event";
const EVT_UNLOCK = "unlock";
const EVT_LOOT = "loot";
const EVT_CRAFT = "craftmsg";
//const EVT_DISABLED = 'disabled';

const BUNDLE_UNLOCKS = "bundleUnlocks";

const LOG_EVENT = 1;
const LOG_UNLOCK = 2;
const LOG_LOOT = 4;
export const LOG_COMBAT = 8;

export const LogTypes = {
	event: LOG_EVENT,
	unlock: LOG_UNLOCK,
	loot: LOG_LOOT,
	combat: LOG_COMBAT,
};

/**
 * @const {string} TRIGGER - event indicating data defined trigger
 * occurred.
 */
export const TRIGGER = "trigger";

/**
 * BASIC ITEM EVENTS
 */
export const TRY_BUY = "buy";
export const TRY_USE = "tryuse";
export const TRY_SELL = "trysell";
export const TRY_USE_WITH = "tryUseOn";
export const USE = "use";

export const SET_SLOT = "set_slot";
export const CLEAR_SLOT = "clear_slot";

/**
 * @event DROP_ITEM - permanently remove an instanced item.
 */
export const DROP_ITEM = "dropitem";

/**
 * Any character died by damage.
 */
export const CHAR_DIED = "char_died";

export const ALLY_DIED = "ally_died";

/**
 * @const {string} COMBAT_WON - all enemies slain in current combat.
 */
export const COMBAT_WON = "combat_won";

export const ENEMY_SLAIN = "slain";

/**
 * @const {string} ENEMY_REWARDS - award rewards and increment kill count for an enemy
 */
export const ENEMY_REWARDS = "enemyreward";
/**
 * @const {string} CHAR_STATE - inform current char state.
 */
export const CHAR_STATE = "charstate";

export const STATE_BLOCK = "stateblock";

/**
 * player defeated by some stat.
 */
const DEFEATED = "defeat";

const DAMAGE_MISS = "dmg_miss";
export const IS_IMMUNE = "is_immune";
export const RESISTED = "resists";

/**
 * @const {string} TASK_REPEATED
 */
const TASK_REPEATED = "taskrepeat";
const TASK_IMPROVED = "taskimprove";
const TASK_DOWNGRADED = "taskdowngrade";

/**
 * stop all running tasks.
 */
const STOP_ALL = "stopall";

/**
 * Dispatched by a Runnable when it has completed.
 * It is the job of the runnable to determine when it has completed.
 */
const TASK_DONE = "taskdone";

/**
 * Action should be stopped by runner.
 */
const HALT_TASK = "halttask";

/**
 * Action blocked or failed.
 * @event TASK_BLOCKED - obj, resumable
 */
const TASK_BLOCKED = "taskblock";

/**
 * Item with attack used. Typically spell; could be something else.
 */
const CHAR_ACTION = "charact";
const ITEM_ACTION = "itemact";
const TRIGGER_ACTION = "triggeraction";
/**
 * Completely delete item data. Use for Custom items only.
 */
const DELETE_ITEM = "delitem";

/**
 * Encounter done.
 */
const ENC_DONE = "encdone";
const ENC_START = "encstart";

/**
 * Too many entities per combat side
 */
const OVERCROWDED = "overcrowded";
/**
 * New character title set.
 */
const CHAR_TITLE = "chartitle";
/**
 * New title added but not necessarily set as main.
 */
const NEW_TITLE = "newtitle";
/**
 * Unique name for your combination of expert classes
 */
const UNIQUE_TITLE = "uniquetitle";

/**
 * Character name changed.
 */
export const CHAR_NAME = "charname";

const LEVEL_UP = "levelup";

/**
 * Character class changed.
 */
const CHAR_CLASS = "charclass";

/**
 * Player's character changed in some way
 * not covered by other events.
 */
const CHAR_CHANGE = "charchange";

/**
 * @const {string} EVT_STAT - statistic event to send to server.
 */
export const EVT_STAT = "stat";

/**
 * @property {string} TOGGLE - toggle a task on/off.
 */
export const TOGGLE = "toggle";

/**
 * Item crafting is demanded
 */
export const CRAFT_ITEM = "craftitem";

export const EVT_INVADER = "invader_spawned";
export const EVT_RAIDED = "invader_succeeded";

export { CHAR_TITLE, NEW_TITLE, UNIQUE_TITLE, LEVEL_UP, CHAR_CLASS, CHAR_CHANGE };

export {
	HALT_TASK,
	EVT_EVENT,
	EVT_UNLOCK,
	EVT_LOOT,
	EVT_CRAFT,
	TASK_DONE,
	CHAR_ACTION,
	ITEM_ACTION,
	TRIGGER_ACTION,
	STOP_ALL,
	DELETE_ITEM,
	TASK_REPEATED,
	TASK_IMPROVED,
	TASK_DOWNGRADED,
	TASK_BLOCKED,
	DAMAGE_MISS,
	DEFEATED,
	ENC_START,
	ENC_DONE,
	OVERCROWDED,
};

export default {
	log: null,

	init(game) {
		this.log = game.log;
		this.game = game;

		/**
		 * @property {.<string,object>}
		 */
		this._triggers = {};
		this.buffer = [];
		this.bufferActive = false;

		this.clearGameEvents();

		events.addListener(EVT_LOOT, this.onLoot, this);
		events.addListener(EVT_CRAFT, this.onCraftMessage, this);
		events.addListener(EVT_UNLOCK, this.onUnlock, this);
		events.addListener(EVT_EVENT, this.onEvent, this);
		events.addListener(LEVEL_UP, this.onLevel, this);
		events.addListener(NEW_TITLE, this.onNewTitle, this);
		events.addListener(UNIQUE_TITLE, this.onUniqueTitle, this);

		events.addListener(TRIGGER, this.doTrigger, this);
		events.addListener(TASK_IMPROVED, this.actImproved, this);
		events.addListener(TASK_DOWNGRADED, this.actDowngraded, this);

		events.addListener(EVT_COMBAT, this.onCombat, this);
		events.addListener(COMBAT_HIT, this.onHit, this);

		events.addListener(EVT_INVADER, this.onInvader, this);
		events.addListener(EVT_RAIDED, this.onRaided, this);

		events.addListener(CHAR_STATE, this.onCharState, this);
		events.addListener(STATE_BLOCK, this.onStateBlock, this);

		events.addListener(ENEMY_SLAIN, this.npcSlain, this);
		events.addListener(ALLY_DIED, this.npcSlain, this);

		events.addListener(DEFEATED, this.onDefeat, this);
		events.addListener(DAMAGE_MISS, this.onMiss, this);
		events.addListener(IS_IMMUNE, this.onImmune, this);
		events.addListener(RESISTED, this.onResist, this);
		events.addListener(ENC_START, this.onEnc, this);

		events.addListener(CRAFT_ITEM, this.onCraft, this);
		events.addListener(OVERCROWDED, this.onOvercrowded, this);
	},

	clearGameEvents() {
		events.removeAllListeners();
	},

	/**
	 *
	 * @param {*} obj
	 */
	clearTriggers(obj) {
		let ons = obj.on;
		if (!ons) return;

		for (let p in ons) {
			this.clearTrigger(p, obj);
		}
	},

	/**
	 *
	 * @param {string} trigger
	 * @param {object} obj
	 */
	clearTrigger(trigger, obj) {
		let trigs = this._triggers.get(trigger);
		if (trigs) {
			trigs.delete(obj);
		}
	},

	/**
	 *
	 * @param {string} trigger
	 * @param {*} obj
	 * @param {*} result
	 */
	addTrigger(trigger, obj, result) {
		let trigs = this._triggers.get(trigger);
		if (!trigs) {
			trigs = {};
			this._triggers.set(trigger, trigs);
		}
	},

	/**
	 *
	 * @param {string} trigger - data defined trigger.
	 */
	doTrigger(trigger) {
		let trigs = this._triggers[trigger];
		if (trigs) {
		}
	},

	/**
	 * Event item event.
	 * @param {Item|Log} it
	 */
	onEvent(it) {
		if (it.hide) return;
		if (it[TYP_PCT] && !it[TYP_PCT].roll()) return;
		if (Array.isArray(it)) {
			for (const m of it) {
				this.onEvent(m);
			}
		} else {
			this.log.log(it.name, it.desc, LOG_EVENT);
		}
	},

	onUnlock(it, force = false) {
		if (it.hide || it.type === EVENT || it.suppressUnlock) return;
		if (!force && it.findTagProp(BUNDLE_UNLOCKS)) {
			this.pushBuffer([EVT_UNLOCK, it]);
			return;
		}

		const evtString =
			(it.hasTag("hall") ? "Hall " : "") +
			uppercase(it.typeName) +
			" Unlocked: " +
			(it.actname ? it.actname : it.name);
		this.log.log(evtString, null, LOG_UNLOCK);
	},

	onBundleUnlock(tag, targets) {
		const count = targets.length;
		const tagName = tag.bundleName ?? tag.name;
		const evtString = "" + count + "x " + tagName + " Unlocked";
		let targetsString = "";
		let tooltipString = "";
		if (tag.bundleVerbose) targetsString = ": " + targets.map(target => target.name).join(", ");
		else tooltipString = targets.map(target => target.name.toTitleCase()).join("\n");
		this.log.log(evtString + targetsString, null, LOG_UNLOCK, null, tooltipString);
	},

	onLoot(loot) {
		let text = this.getDisplay(loot);

		if (!text || Number.isNaN(text)) return;

		this.log.log("LOOT", text, LOG_LOOT);
	},

	onCraftMessage(loot) {
		let text = this.getDisplay(loot);

		if (!text || Number.isNaN(text)) return;

		this.log.log("CRAFTED", text, LOG_LOOT);
	},

	/**
	 * Get display string for item or item list.
	 * Empty and null entries are skipped.
	 * @param {string|string[]|Nameable} it
	 * @returns {string}
	 */
	getDisplay(it) {
		if (!it) return null;

		if (typeof it === "object") {
			if (Array.isArray(it)) {
				let s,
					res = [];
				for (let i = it.length - 1; i >= 0; i--) {
					s = this.getDisplay(it[i]);
					if (s) res.push(s);
				}

				if (res.length > 0) return res.join(", ");
			} else return it.name.toTitleCase();
		} else if (typeof it === "string") return it.toTitleCase();

		return null;
	},

	/**
	 *
	 * @param {*} t
	 * @param {number} len - new title number.
	 */
	onNewTitle(t, len) {
		this.log.log("Title Earned: " + uppercase(t), null, LOG_UNLOCK);

		this.dispatch(EVT_STAT, "titles", len);
	},

	onUniqueTitle(t) {
		this.log.log(t, "is what the world calls you.", LOG_UNLOCK);
	},

	actImproved(it) {
		this.log.log(it.name.toTitleCase() + " Improved", null, LOG_UNLOCK);
	},

	actDowngraded(it) {
		this.log.log(it.name.toTitleCase() + " Downgraded", null, LOG_UNLOCK);
	},

	onLevel(player, lvl) {
		this.log.log(player.name + " Level Up!", null, LOG_EVENT);

		this.dispatch(EVT_STAT, "level", lvl);
	},

	onDefeat(locale) {
		this.log.log("RETREAT", "Leaving " + locale.name.toTitleCase(), LOG_COMBAT);
	},

	/**
	 *
	 * @param {Char} target
	 * @param {string} kind
	 */
	onImmune(target, kind) {
		this.log.log("IMMUNE", target.name.toTitleCase() + " Is Immune To " + kind, LOG_COMBAT);
	},

	onResist(target, kind) {
		this.log.log("RESISTS", target.name.toTitleCase() + " Resists " + kind, LOG_COMBAT);
	},

	onMiss(msg) {
		this.log.log("", msg.toString().toTitleCase(), LOG_COMBAT);
	},

	onEnc(title, msg) {
		this.log.log(title.toString().toTitleCase(), Array.isArray(msg) ? msg.join("\n") : msg, LOG_COMBAT);
	},

	onCombat(title, msg) {
		if (Array.isArray(msg)) {
			for (let i = 0; i < msg.length; i++) {
				const sub = msg[i];
				if (sub[TYP_PCT] && sub[TYP_PCT].roll()) {
					this.onCombat(title, sub);
					return;
				} else this.onCombat(title, sub);
			}
		} else if (typeof msg === "object") {
			this.log.log(msg.name || title, msg.desc, LOG_COMBAT);
		} else this.log.log(title, msg, LOG_COMBAT);
	},

	/**
	 * @param {string} msg
	 */
	onHit(target, dmg, source) {
		let msg = source.toString().toTitleCase();
		msg += " hits " + target.name.toString().toTitleCase();
		msg += " for " + precise(dmg, 1);
		msg += " damage";

		this.log.log("", msg, LOG_COMBAT);
	},

	onInvader(invader) {
		let msg = invader.toString().toTitleCase();
		msg += " is attacking";
		this.log.log("", msg, LOG_COMBAT);
	},

	onRaided(invader) {
		let msg = invader.toString().toTitleCase();
		msg += " has raided your domain!";
		this.log.log("Raided", msg, LOG_COMBAT);
	},

	/**
	 * Action blocked by state/reason.
	 * @param {Char} char
	 * @param {Dot} state
	 */
	onStateBlock(char, state) {
		this.log.log(state.adj, char.name + " Is " + state.adj, LOG_COMBAT);
	},

	/**
	 * Char has entered state.
	 * @param {Char} char
	 * @param {Dot} state
	 */
	onCharState(char, state) {
		this.log.log(state.adj, char.name + " Is " + state.adj, LOG_COMBAT);
	},

	onCraft(item) {
		if (item.cost) game.payCost(item.cost);

		const instance = game.itemGen.instance(item.template, item.material);
		game.state.inventory.add(instance);
		this.emit(EVT_CRAFT, instance);
	},

	npcSlain(enemy, attacker) {
		this.log.log(
			enemy.name.toTitleCase() + " Slain",
			attacker && attacker?.name?.toTitleCase() ? " By " + attacker.name.toTitleCase() : "",
			LOG_COMBAT,
		);
	},

	onOvercrowded(name, team) {
		this.log.log("Overcrowding", name.toTitleCase() + " cannot join " + team + " due to overcrowding", LOG_COMBAT);
	},
	/**
	 * Dispatch a game-level event.
	 * @param  {...any} params
	 */
	emit(...params) {
		events.emit.apply(events, params);
	},

	/**
	 *
	 * Add game-event listener.
	 * @param {string} evt
	 */
	add(evt, listener, context) {
		events.addListener(evt, listener, context);
	},

	/**
	 * listen for system-level events.
	 * @param {*} evt
	 * @param {*} f
	 * @param {*} context
	 */
	listen(evt, f, context) {
		sys.addListener(evt, f, context);
	},

	removeListener(evt, f) {
		sys.removeListener(evt, f);
	},
	/**
	 * Dispatch a system-level event.
	 * pause,save,reload,etc.
	 * @param  {...any} params
	 */
	dispatch(...params) {
		sys.emit.apply(sys, params);
	},

	pushBuffer(item) {
		this.buffer.push(item);
		this.bufferActive = true;
	},

	getBuffered(label) {
		return this.buffer.filter(event => event[0] === label).map(event => event[1]);
	},

	/**
	 * Resolve events that were saved for bundling.
	 * Currently only affects unlocks.
	 */
	flushBuffer() {
		if (!this.buffer.length) return;
		if (this.bufferActive) return (this.bufferActive = false);
		this.flushUnlocks(this.getBuffered(EVT_UNLOCK));
		this.buffer = [];
	},

	flushUnlocks(unlockTargets) {
		const bundleTagTargets = new Map();
		for (let i = unlockTargets.length - 1; i >= 0; i--) {
			const target = unlockTargets[i];
			const targetTags = target.filterTags(BUNDLE_UNLOCKS);
			if (!targetTags?.length) {
				this.onUnlock(target, true);
				continue;
			}
			for (let targetTag of targetTags) {
				if (!bundleTagTargets.has(targetTag)) {
					bundleTagTargets.set(targetTag, new Set());
				}
				bundleTagTargets.get(targetTag).add(target);
			}
		}
		while (bundleTagTargets.size > 0) {
			let maxTag = null;
			let maxTagSize = 0;
			for (let [tag, targets] of bundleTagTargets.entries()) {
				if (targets.size > maxTagSize) [maxTag, maxTagSize] = [tag, targets.size];
			}
			if (maxTagSize == 0) break;
			let targets = Array.from(bundleTagTargets.get(maxTag));
			if (maxTagSize > 1) {
				this.onBundleUnlock(maxTag, targets);
				for (let target of targets) {
					// Deletes target from our own targets but by this point that doesn't matter.
					for (let [otherTag, otherTargets] of bundleTagTargets.entries()) otherTargets.delete(target);
				}
			} else if (maxTagSize == 1) this.onUnlock(targets[0], true);
			bundleTagTargets.delete(maxTag);
		}
	},
};
