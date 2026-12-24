/**
 * Reads save files before they are loaded. Nothing here changes the game.
 */

export const HALL = "hall";
export const WIZARD = "wizard";

/** Reasons why a file is refused. */
export const UNREADABLE = "This file could not be read.";
export const NOT_JSON = "This is not a save file, or a part of it is missing.";
export const NOT_SAVE = "This is not a save file of this game.";
export const BAD_HALL = "This Hall save is damaged.";

const isObject = v => v !== null && typeof v === "object" && !Array.isArray(v);
const text = v => (typeof v === "string" ? v.trim() : "");
const isId = v => (typeof v === "string" && v !== "") || typeof v === "number";

/**
 * @returns {?number} null if the file has no usable number.
 */
function number(v) {
	if (isObject(v)) v = v.val ?? v.value ?? v.base;
	if (typeof v !== "number" && !text(v)) return null;
	return Number.isFinite(+v) ? +v : null;
}

/** Id under which the game stores a wizard. */
export const saveId = save => save.pid || save.items?.player?.pid || save.items?.player?.hid || null;

/**
 * Old saves miss many fields, but every version writes the player.
 * Without it the game starts a new wizard and reports no error.
 */
function isWizard(save) {
	const player = isObject(save) && isObject(save.items) && save.items.player;
	return isObject(player) && Object.keys(player).length > 0;
}

/**
 * Name and level are null when the file doesn't have them.
 */
function wizardInfo(save) {
	const time = number(save.lastUpdate);
	return {
		// the game takes the name of the player, the other one is only a label.
		name: text(save.items.player?.name) || text(save.name) || null,
		level: number(save.items.level),
		time: time > 0 ? time : null,
	};
}

/** Id of the wizard in a slot. Old files call it hid. */
const slotId = char => char?.pid || char?.hid;

/**
 * Wizards of a Hall file by the id under which the game stores them.
 * @returns {?Map<string|number, object>} null if something would be lost or stored under a wrong id.
 */
function hallSaves(chars) {
	const saves = new Map();
	const known = new Map();
	for (const save of chars) {
		// a slot whose wizard was not found during the export.
		if (save == null) continue;
		if (!isWizard(save) || !isId(saveId(save))) return null;

		// Slots with the same wizard are exported as equal copies. Of different ones only the first would stay.
		const id = saveId(save);
		const json = JSON.stringify(save);
		if ((known.get(String(id)) ?? json) !== json) return null;
		known.set(String(id), json);
		saves.set(id, wizardInfo(save));
	}
	return saves;
}

/**
 * The game doesn't check the file: it starts a new wizard if the current one is not found,
 * and stores wizards which are not in the list too.
 * @returns {?{curId:string|number, info:object}} null if loading the file would lose progress.
 */
function readHall({ hall, chars }) {
	if (!isObject(hall) || !Array.isArray(hall.chars) || !Array.isArray(chars)) return null;
	if (hall.items != null && !isObject(hall.items)) return null;
	if (!hall.chars.every(c => c == null || isObject(c))) return null;

	const saves = hallSaves(chars);
	if (!saves) return null;

	// old files keep the number of the slot instead of the id.
	const curId = hall.active || !hall.curId ? slotId(hall.chars[hall.active || 0]) : hall.curId;
	if (!saves.has(curId)) return null;
	const current = hall.chars.findIndex(c => c && slotId(c) === curId);

	const wizards = [];
	const listed = new Set();
	hall.chars.forEach((char, slot) => {
		// for the game a slot without a name is empty, unless its wizard is loaded at once.
		if (!char || (!char.name && slot !== current)) return;
		const id = slotId(char);
		const save = saves.get(id);
		if (save) listed.add(id);
		// the slot only repeats what the wizard had when the Hall was saved.
		wizards.push({
			name: save?.name || text(char.name) || null,
			level: save?.level ?? number(char.level),
			current: slot === current,
			missing: !save,
		});
	});
	if (listed.size !== saves.size) return null;
	// without items the file is still loaded, but the upgrades of the Hall start from nothing.
	return { curId, info: { name: text(hall.name) || null, wizards, noUpgrades: hall.items == null } };
}

/**
 * @param {string} json - contents of the file.
 * @returns {{error:string}|{type:string, data:object, info:object}} data is ready to be loaded, info is for display.
 */
export function readSave(json) {
	let data;
	try {
		data = JSON.parse(json);
	} catch {
		return { error: NOT_JSON };
	}
	if (!isObject(data)) return { error: NOT_SAVE };

	if (data.type === HALL) {
		const hall = readHall(data);
		if (!hall) return { error: BAD_HALL };
		// The game takes the first slot of old files, number 0, for no slot at all. So the id is always given.
		return { type: HALL, data: { ...data, hall: { ...data.hall, active: undefined, curId: hall.curId } }, info: hall.info };
	}
	return isWizard(data) ? { type: WIZARD, data, info: wizardInfo(data) } : { error: NOT_SAVE };
}

/**
 * Wizard whose place the file takes. The rule is the one of Profile.gameLoaded:
 * the slot with the same id, otherwise the current slot.
 * @param {object} data - save of a wizard.
 * @param {?Hall} hall
 * @returns {?CharInfo} wizard of another slot, null for the current one.
 */
export function otherSlot(data, hall) {
	const id = data.pid || data.items.player?.hid;
	const slot = id && hall ? hall.pidSlot(id) : -1;
	return slot >= 0 && slot !== hall.curSlot ? hall.getSlot(slot) : null;
}
