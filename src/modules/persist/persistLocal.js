import { STORAGE_PREFIX } from "../../storageScope.js";
/**
 * window.localStorage is deprecated due to size limitations.
 * Should only be used as a fallback.
 * @param {*} persist
 * @returns
 */
export const useLocalStorage = persist => {
	const SAVE_DIR = STORAGE_PREFIX;
	const CHARS_DIR = "chars/";

	return persist.addLoader({
		fallback: true,

		/**
		 * Clear all stored data.
		 */
		clearAll() {
			const storage = window.localStorage;
			// GitHub Pages projects share one origin with the owner's homepage.
			for (let i = storage.length - 1; i >= 0; i--) {
				const key = storage.key(i);
				if (key === this.hallLoc("hall") || key.startsWith(SAVE_DIR + CHARS_DIR) || key.startsWith(SAVE_DIR + "settings//")) {
					storage.removeItem(key);
				}
			}
		},

		deleteChar(charid) {
			window.localStorage.removeItem(this.charLoc(charid));
		},

		saveChar(data, charid) {
			window.localStorage.setItem(this.charLoc(charid), data);
		},

		loadChar(charid) {
			const str = window.localStorage.getItem(this.charLoc(charid));

			if (str) {
				return JSON.parse(str);
			}
			console.log("CHAR NOT FOUND");
			return null;
		},

		/**
		 *
		 * @param {string} data
		 */
		saveHall(data, hid) {
			window.localStorage.setItem(this.hallLoc(hid), data);
		},

		loadHall(hid) {
			let str = window.localStorage.getItem(this.hallLoc(hid));
			if (str) return JSON.parse(str);
			console.log("LOCAL HALL NOT FOUND");
			return null;
		},

		charLoc(charid) {
			return SAVE_DIR + CHARS_DIR + charid;
		},

		hallLoc(hid) {
			return SAVE_DIR + hid;
		},
	});
};
