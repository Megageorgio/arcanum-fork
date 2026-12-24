import { reactive } from "vue";
import { STORAGE_PREFIX } from "../../storageScope.js";

// A browser preference, like the text size: the same for all characters and never part of a save.
// The hidden panels are stored, so a panel added later is visible at first.
const storageKey = STORAGE_PREFIX + "arcanum.ui.hiddenPanels";

/** Panels the player can hide, with their names in the settings. */
export const PANELS = {
	resources: "Resources",
	vitals: "Vitals",
	log: "Log",
	strip: "Top row on narrow screens",
};
const ids = Object.keys(PANELS);

function initialHidden() {
	try {
		return (globalThis.localStorage.getItem(storageKey) ?? "").split(" ");
	} catch {
		return [];
	}
}
const hidden = initialHidden();

/** Which panels are shown. Only the view: hidden panels keep their state and their data. */
export const panels = reactive(Object.fromEntries(ids.map(id => [id, !hidden.includes(id)])));

function store() {
	try {
		globalThis.localStorage.setItem(storageKey, ids.filter(id => !panels[id]).join(" "));
	} catch {
		// The panels still change when storage is disabled.
	}
}

export function setPanel(id, shown) {
	if (!ids.includes(id)) return;
	panels[id] = !!shown;
	store();
}

export function showAllPanels() {
	for (const id of ids) panels[id] = true;
	store();
}

export const allShown = () => ids.every(id => panels[id]);
