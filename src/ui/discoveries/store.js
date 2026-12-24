import { reactive } from "vue";
import Game from "@/game";
import Events, { EVT_UNLOCK, LogTypes } from "@/events";
import Settings from "modules/settings";
import { uppercase } from "@/util/util";
import { EVENT } from "@/values/consts";

/**
 * What the player has discovered but not looked at yet, the last few discoveries and a note.
 * Only a display aid: it is kept in the settings by the id of the character, never in a save file.
 */
const STORE = "discoveries";
export const MAX_RECENT = 3;
export const MAX_NOTE = 500;

const INFRASTRUCTURE_TAG = "t_infrastructure";

/** Entries which carry a mark of their own. For the others opening the tab is all there is to see. */
const LISTED = new Set([
	"task",
	"upgrade",
	"quest",
	"class",
	"furniture",
	"skill",
	"spell",
	"potion",
	"locale",
	"dungeon",
	"clash",
	"Glossary entry",
]);

/** Tabs to open one after another to see an item of this type. */
const TABS = {
	task: ["sect_main"],
	upgrade: ["sect_main"],
	quest: ["sect_main"],
	class: ["sect_main"],
	skill: ["sect_skills"],
	home: ["sect_home"],
	locale: ["sect_raid"],
	dungeon: ["sect_raid"],
	clash: ["sect_raid"],
	spell: ["sect_spells"],
	potion: ["sect_potions"],
	zone: ["sect_domain", "Zones"],
	"Glossary entry": ["sect_glossary"],
};

/** Shown in a part of the equipment tab which has to be unlocked separately. */
const EQUIP_PARTS = { enchant: "sect_enchant", armor: "sect_craft", weapon: "sect_craft", material: "sect_craft" };

/**
 * @property {?string} pid - character the data belongs to.
 * @property {object<string,string[]>} data.fresh - new items by id, each with the tabs not opened since.
 * @property {string[]} data.recent - ids of the last discoveries, newest first.
 * @property {string} data.note
 * @property {string[]} path - tabs which still have to be opened to follow a link.
 */
export const Discoveries = reactive({ pid: null, data: { fresh: {}, recent: [], note: "" }, path: [] });

// The log keeps only text. These lead from the text of this session back to the items.
const titles = new Map();
const names = new Map();

const find = id => Game.state?.getData(id);
const isSection = it => typeof it.id === "string" && it.id.startsWith("sect_");
const isOpen = it => !!it && !it.disabled && !(it.locks > 0) && it.locked === false && !it.maxed?.();

let saveTimer = 0;
export function saveNow() {
	clearTimeout(saveTimer);
	Events.dispatch("save-settings");
}
function saveSoon() {
	clearTimeout(saveTimer);
	saveTimer = setTimeout(saveNow, 500);
}

/** @returns {?string[]} tabs which show the item, null if it has no place of its own. */
function tabsOf(it) {
	if (isSection(it)) {
		if (!it.parent) return [it.id];
		if (it.parent === "home") return ["sect_home", it.id];
		return it.parent === "sect_equip" ? [it.parent] : null;
	}
	if (it.type === "furniture") {
		return it.hasTag?.(INFRASTRUCTURE_TAG) ? ["sect_domain", "Infrastructure"] : ["sect_home", "sect_furniture"];
	}
	if (Object.hasOwn(EQUIP_PARTS, it.type)) return isOpen(find(EQUIP_PARTS[it.type])) ? ["sect_equip"] : null;
	// upgrades of the Hall are in its own window, which is opened from the home.
	if (it.type === "upgrade" && it.module === "hall") return ["sect_home"];
	return Object.hasOwn(TABS, it.type) ? TABS[it.type] : null;
}

/** Same text as in the log, except that the log leaves out the type of a section. */
export function unlockTitle(it) {
	return sectionTitle(
		`${it.hasTag?.("hall") ? "Hall " : ""}${uppercase(it.typeName)} Unlocked: ${it.actname ? it.actname : it.name}`,
	);
}
export const sectionTitle = title => (title?.startsWith(" Unlocked: ") ? "Section" + title : title);

/**
 * Called in the middle of a game tick, for the same items the log reports.
 */
function onUnlock(it) {
	if (!it?.id || it.hide || it.type === EVENT || it.suppressUnlock) return;
	const { data } = Discoveries;
	data.recent = [it.id, ...data.recent.filter(id => id !== it.id)].slice(0, MAX_RECENT);

	titles.set(unlockTitle(it), it.id);
	const name = String(it.name).toLowerCase();
	names.set(name, [...(names.get(name) ?? []).filter(id => id !== it.id), it.id]);

	const tabs = tabsOf(it);
	if (tabs) data.fresh[it.id] = [...tabs];
}

/**
 * The game is loaded and everything the save already contained is unlocked, so only later unlocks are new.
 * Listeners of the previous game were removed when this one started to load.
 */
function start() {
	const { pid } = Game.state;
	const saved = Settings.getSubVar(STORE, pid);
	// a discovery made after the last save of the game has not happened yet.
	const known = id => typeof id === "string" && find(id)?.locked === false;

	const fresh = {};
	for (const [id, tabs] of Object.entries(saved?.fresh ?? {})) {
		if (known(id) && Array.isArray(tabs)) fresh[id] = tabs.filter(tab => typeof tab === "string");
	}
	const data = {
		fresh,
		recent: Array.isArray(saved?.recent) ? saved.recent.filter(known).slice(0, MAX_RECENT) : [],
		note: typeof saved?.note === "string" ? saved.note.slice(0, MAX_NOTE) : "",
	};
	// the settings hold the same object, so changes are written whenever the settings are.
	Settings.setSubVar(STORE, pid, data);
	Object.assign(Discoveries, { pid, data, path: [] });
	titles.clear();
	names.clear();
	Events.add(EVT_UNLOCK, onUnlock);
}
Events.listen("game-loaded", start);

// not Object.hasOwn: Vue does not track it, so the mark would stay on the screen.
export const isNew = id => Discoveries.data.fresh.hasOwnProperty(id);

/** The player has looked at the entry. */
export function seen(id, pid = Discoveries.pid) {
	if (pid !== Discoveries.pid || !isNew(id)) return;
	delete Discoveries.data.fresh[id];
	saveSoon();
}

/** @returns {boolean} true if something appeared in the tab since it was last open. */
export const hasNew = tab => Object.values(Discoveries.data.fresh).some(tabs => tabs.includes(tab));

/** The tab is open. Marks of the entries inside stay until the player sees the entries. */
export function visit(tab) {
	const { fresh } = Discoveries.data;
	for (const [id, tabs] of Object.entries(fresh)) {
		if (!tabs.includes(tab)) continue;
		const left = tabs.filter(t => t !== tab);
		if (left.length || LISTED.has(find(id)?.type)) fresh[id] = left;
		else delete fresh[id];
	}
	saveSoon();
}

/** @returns {?string[]} tabs to open, null unless both the item and its section are already open to the player. */
export function pathTo(it) {
	if (!it || it.locked !== false) return null;
	const tabs = tabsOf(it);
	return tabs?.every(tab => !tab.startsWith("sect_") || isOpen(find(tab))) ? tabs : null;
}

/** Show the section of the item. The menus open their tabs one by one, nothing is used. */
export function goTo(it) {
	const path = pathTo(it);
	if (path) Discoveries.path = [...path];
	return !!path;
}

/**
 * @param {LogItem} entry
 * @returns {?GData} unlocked item the entry is about, if its section can be shown.
 */
export function targetOf(entry) {
	if (!(entry.type & LogTypes.unlock) || !entry.title) return null;
	const title = sectionTitle(entry.title);
	if (titles.has(title)) {
		const it = find(titles.get(title));
		return pathTo(it) ? it : null;
	}
	const bundle = /^\d+x .+? Unlocked(?:: (.+))?$/.exec(title);
	if (!bundle) return null;
	const items = (bundle[1]?.split(", ") ?? (entry.tooltipString || "").split("\n"))
		.flatMap(name => names.get(name.toLowerCase()) ?? [])
		.map(find)
		.filter(pathTo);
	// a group scattered over several sections has no single place to go.
	return new Set(items.map(it => pathTo(it)[0])).size === 1 ? items[0] : null;
}

/** @returns {GData[]} the last discoveries, newest first. */
export const recentItems = () => Discoveries.data.recent.map(find).filter(it => it?.locked === false);

export function setNote(text) {
	Discoveries.data.note = String(text).slice(0, MAX_NOTE);
	saveSoon();
}
