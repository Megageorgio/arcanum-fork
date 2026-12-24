import { language, translateItemName } from "@/i18n/display";

const escapeRegex = text => text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");

/**
 * Case-insensitive test for text typed by the player.
 * "|" separates alternatives, everything else is matched literally.
 * @param {string} text
 * @returns {RegExp}
 */
export const searchRegex = text =>
	new RegExp(
		text
			.split("|")
			.filter(part => part.length > 0)
			.map(escapeRegex)
			.join("|"),
		"i",
	);

const fold = text => text.toLowerCase().replace(/ё/g, "е");

/**
 * Whether the translated name shown to the player matches the search text.
 * Terms separated by spaces must all match, "|" separates alternatives.
 * Always false for the original language, whose names are searched by each list itself.
 * @param {?object} item
 * @param {string} text
 * @returns {boolean}
 */
export const matchesDisplayName = (item, text) => {
	if (language.value === "en" || typeof item?.name !== "string") return false;
	const name = fold(translateItemName(item.name, item.name, item.instanced));
	return fold(text)
		.split("|")
		.some(group => {
			const terms = group.split(" ").filter(term => term.length > 0);
			return terms.length > 0 && terms.every(term => name.includes(term));
		});
};
