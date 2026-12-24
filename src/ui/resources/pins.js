import Settings from "modules/settings";

/**
 * Resources the player keeps at the top of a narrow screen, and the resource groups the player closed.
 * Settings are shared by all characters, so both are stored by the id of the character.
 */
export const MAX_PINS = 4;

const PINS = "resPins";
const groupsKey = pid => `resGroups_${pid}`;

/** @returns {string[]} ids in the order they were picked. */
export function loadPins(pid) {
	const ids = Settings.getSubVar(PINS, pid);
	if (!Array.isArray(ids)) return [];
	return [...new Set(ids.filter(id => typeof id === "string"))].slice(0, MAX_PINS);
}

/**
 * Pick a resource or put it back. Nothing changes if there is no room left.
 * @param {string[]} pins - the pins the player sees, so an unavailable one never takes up room.
 * @returns {string[]} new pins.
 */
export function togglePin(pid, pins, id) {
	const picked = pins.includes(id);
	if (!picked && pins.length >= MAX_PINS) return pins;
	return Settings.setSubVar(PINS, pid, picked ? pins.filter(p => p !== id) : [...pins, id]);
}

export const isGroupOpen = (pid, group) => Settings.getSubVar(groupsKey(pid), group) ?? true;
export const setGroupOpen = (pid, group, open) => Settings.setSubVar(groupsKey(pid), group, open);
