import { ref } from "vue";
import { STORAGE_PREFIX } from "../../storageScope.js";

// A browser preference, like the language: the same for all characters and never part of a save.
const storageKey = STORAGE_PREFIX + "arcanum.ui.textScale";
export const TEXT_SCALES = [100, 115, 130];

const valid = value => (TEXT_SCALES.includes(Number(value)) ? Number(value) : TEXT_SCALES[0]);

function initialScale() {
	try {
		return valid(globalThis.localStorage.getItem(storageKey));
	} catch {
		return TEXT_SCALES[0];
	}
}
export const textScale = ref(initialScale());

function apply() {
	if (typeof document === "undefined") return;
	// at 100% the size chosen in the browser stays as it is.
	document.documentElement.style.fontSize = textScale.value === 100 ? "" : textScale.value + "%";
}
apply();

export function setTextScale(value) {
	textScale.value = valid(value);
	apply();
	try {
		globalThis.localStorage.setItem(storageKey, String(textScale.value));
	} catch {
		// The size still changes when storage is disabled.
	}
}
