/**
 * Browsers often have no hyphenation rules for Russian and cut long words at any letter.
 * Soft hyphens between syllables are invisible unless the word has to be broken.
 */
const MIN_WORD = 13;
/** Letters which stay together at both ends of a word. */
const MIN_PART = 3;
const SHY = "\u00AD";

const VOWEL = "[аеёиоуыэюя]";
const CONSONANT = "[бвгджзклмнпрстфхцчшщ]";
const LETTER = "[а-яё]";
const BREAKS = [
	`(?<=[йьъ])(?=${LETTER}{2})`,
	`(?<=${VOWEL})(?=${CONSONANT}${VOWEL})`,
	`(?<=${VOWEL}${CONSONANT})(?=${CONSONANT}${VOWEL})`,
	`(?<=${VOWEL}${CONSONANT})(?=${CONSONANT}{2}${VOWEL})`,
	`(?<=${VOWEL}${CONSONANT}{2})(?=${CONSONANT}{2}${VOWEL})`,
];
const SYLLABLES = new RegExp(`(?<=${LETTER}{${MIN_PART}})(?:${BREAKS.join("|")})(?=${LETTER}{${MIN_PART}})`, "giu");
const LONG_WORD = new RegExp(`${LETTER}{${MIN_WORD},}`, "giu");

export const hyphenate = text =>
	typeof text === "string" ? text.replace(LONG_WORD, word => word.replace(SYLLABLES, SHY)) : text;
