import { reactive } from "vue";
import { readSave, UNREADABLE } from "@/ui/safeguards/saveFile.js";

export const READING = "reading";
export const READY = "ready";
export const APPLYING = "applying";
export const ERROR = "error";

export const UNCHANGED = "Nothing was changed.";
export const NOT_COPIED = "The current progress could not be copied, so the file was not loaded.";
export const RESTORED = "The file could not be loaded. The previous progress is back.";
export const FAILED = "The file could not be loaded. Try refreshing the page.";

/**
 * Loading of a save file. Until the player confirms, only this object changes and the game keeps running.
 */
export const SaveImport = reactive({
	/** @property {?string} stage - null while there is nothing to show. */
	stage: null,
	file: "",
	type: null,
	info: null,
	error: null,
	note: null,
});

/** Parsed file. Not reactive: the game changes the object while loading it. */
let pending = null;
/** Number of the last file: slower reads of earlier files are ignored. */
let last = 0;

const show = vars => Object.assign(SaveImport, { stage: null, file: "", type: null, info: null, error: null, note: null }, vars);

export const isImporting = () => SaveImport.stage === APPLYING;
export const pendingSave = () => pending;

/**
 * Read a file and show what is in it.
 * @param {?File} file
 */
export async function openSaveFile(file) {
	if (!file || isImporting()) return;

	const own = ++last;
	pending = null;
	show({ stage: READING, file: file.name });

	let save;
	try {
		save = readSave(await file.text());
	} catch (err) {
		console.warn(err);
		save = { error: UNREADABLE };
	}
	// cancelled, or another file was chosen.
	if (own !== last) return;

	if (save.error) {
		show({ stage: ERROR, file: file.name, error: save.error, note: UNCHANGED });
		return;
	}
	pending = save.data;
	show({ stage: READY, file: file.name, type: save.type, info: save.info });
}

export function cancelImport() {
	if (isImporting()) return;
	last++;
	pending = null;
	show();
}

async function tryLoad(host, type, data) {
	try {
		return await host.load(type, data);
	} catch (err) {
		console.error(err);
		return false;
	}
}

/**
 * Loading destroys the running game first, so a copy of it is kept until the file has proved to work.
 * @returns {?string} error message.
 */
async function applySave(host, type, data) {
	await host.ready();
	host.pause();

	let backup;
	try {
		backup = await host.backup(type);
	} catch (err) {
		console.error(err);
		host.unpause();
		return NOT_COPIED;
	}
	if (await tryLoad(host, type, data)) return null;
	return backup && (await tryLoad(host, type, backup)) ? RESTORED : FAILED;
}

/**
 * Load the file which is shown now.
 * @param {object} host
 * @param {() => Promise} host.ready - resolves when the game doesn't load anything.
 * @param {() => void} host.pause
 * @param {() => void} host.unpause
 * @param {(type:string) => Promise<?object>} host.backup - copy of the current progress, null if there is none.
 * @param {(type:string, data:object) => Promise<boolean>} host.load - false if the game doesn't run afterwards.
 */
export async function confirmImport(host) {
	if (SaveImport.stage !== READY) return;

	const { file, type } = SaveImport;
	const data = pending;
	pending = null;
	SaveImport.stage = APPLYING;

	let error;
	try {
		error = await applySave(host, type, data);
	} catch (err) {
		console.error(err);
		error = FAILED;
	}
	show(error ? { stage: ERROR, file, error } : {});
}
