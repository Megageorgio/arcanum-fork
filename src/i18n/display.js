import { STORAGE_PREFIX } from "../storageScope.js";
import { ref, readonly } from "vue";
import core from "./ru/core.json";
import world from "./ru/world.json";
import magic from "./ru/magic.json";
import ui from "./ru/ui.json";

// A display preference, independent of the Hall, wizard and game settings.
const storageKey = STORAGE_PREFIX + "arcanum.ui.language";
function initialLanguage() {
	try {
		return globalThis.localStorage.getItem(storageKey) === "ru" ? "ru" : "en";
	} catch {
		return "en";
	}
}
const current = ref(initialLanguage());
export const language = readonly(current);

function updateDocumentLanguage() {
	if (typeof document !== "undefined") document.documentElement.lang = current.value;
}
updateDocumentLanguage();

export function setLanguage(next) {
	if (next !== "en" && next !== "ru") return;
	current.value = next;
	updateDocumentLanguage();
	try {
		globalThis.localStorage.setItem(storageKey, next);
	} catch {
		// The switch still works when storage is disabled.
	}
}

const normalized = text => text.trim().replace(/\s+/gu, " ");
const exact = new Map();
const folded = new Map();
for (const catalog of [core, world, magic, ui]) {
	for (const [source, target] of Object.entries(catalog)) {
		if (typeof target === "string" && target.trim()) exact.set(source, target);
	}
}
const itemPatterns = [];
for (const [source, target] of exact) {
	const parts = source.split("%i");
	if (parts.length === 2 && parts.some(Boolean) && !source.includes("%s") && target.includes("%i")) {
		itemPatterns.push({ prefix: parts[0].toLowerCase(), suffix: parts[1].toLowerCase(), target });
	}
	const key = normalized(source).toLowerCase();
	// Never guess if normalizing case/whitespace loses a meaningful distinction.
	if (folded.has(key) && folded.get(key) !== target) folded.set(key, null);
	else if (!folded.has(key)) folded.set(key, target);
}

// Locations, Hall resources and some items carry a symbol before the name: "🌳The Empty Throne".
const SYMBOLS = /^[^\p{L}\p{N}\s"'([{<+\-–—.,:;/%&…]+\s*(?=\p{L})/u;

function lookup(source) {
	const match = lookupText(source);
	if (match !== undefined) return match;
	const symbols = SYMBOLS.exec(source)?.[0];
	if (!symbols) return undefined;
	const rest = lookupText(source.slice(symbols.length));
	return rest === undefined ? undefined : symbols + rest[0].toUpperCase() + rest.slice(1);
}

// Names are stored in lower case and shown in title case. The translation follows the shown form,
// unless the catalog has an entry for exactly this spelling.
const sameCase = (shown, text) => (text && /^\p{Lu}/u.test(shown) ? text[0].toUpperCase() + text.slice(1) : text);

function lookupText(source) {
	if (exact.has(source)) return exact.get(source);
	const trimmed = source.trim();
	if (!trimmed) return undefined;
	const match = exact.get(trimmed) ?? sameCase(trimmed, folded.get(normalized(trimmed).toLowerCase()));
	if (match == null) return undefined;
	const start = source.indexOf(trimmed);
	return source.slice(0, start) + match + source.slice(start + trimmed.length);
}

export function translate(source, original = source) {
	if (current.value !== "ru" || typeof source !== "string") return original;
	const match = lookup(source);
	if (match === undefined) return (typeof original === "string" ? lookup(original) : undefined) ?? original;
	return retitled(source, original) ? sameCase(withoutSymbols(original), match) : match;
}

const withoutSymbols = text => text.slice(SYMBOLS.exec(text)?.[0].length ?? 0);
/** Whether the original is the same name in another case: "dark bolt" shown as "Dark Bolt". */
const retitled = (source, original) => typeof original === "string" && source !== original && source.toLowerCase() === original.toLowerCase();

// Match complete, known affixes on generated item names; don't guess where a
// material name or the output of a formula might begin or end.
export function translateItemName(source, original = source, instanced = false) {
	if (current.value !== "ru" || typeof source !== "string") return original;
	if (lookup(source) !== undefined) return translate(source, original);
	if (instanced) {
		const foldedName = source.toLowerCase();
		for (const { prefix, suffix, target } of itemPatterns) {
			if (source.length <= prefix.length + suffix.length || !foldedName.startsWith(prefix) || !foldedName.endsWith(suffix)) continue;
			const base = source.slice(prefix.length, source.length - suffix.length);
			// inside a phrase the name keeps the case of the catalog.
			const name = lookup(base.toLowerCase()) ?? lookup(base) ?? base;
			return sameCase(original, target.replace("%i", () => name));
		}
	}
	return translate(source, original);
}

// Descriptions and tooltips may be arrays or newline-separated catalog entries.
export function translateLines(source) {
	const original = Array.isArray(source) ? source.join("\n") : source;
	if (current.value !== "ru" || typeof original !== "string") return original;
	return lookup(original) ?? original.split(/(\r?\n)/).map(line => {
		const delay = /^Turn delay: ([+-]?[\d.]+(?:e[+-]?\d+)?) seconds$/i.exec(line);
		return lookup(line) ?? (delay ? `${lookup("Turn delay:")} ${delay[1]} ${lookup("s")}` : line);
	}).join("");
}

export function translateList(source) {
	if (current.value !== "ru" || typeof source !== "string") return source;
	return lookup(source) ?? source.split(/(,\s+)/).map(part => lookup(part) ?? part).join("");
}

const UNLOCK_TYPES = {
	upgrade: "улучшение", task: "занятие", spell: "заклинание", skill: "навык", home: "дом", furniture: "обстановка",
	potion: "зелье", class: "класс", quest: "задание", locale: "местность", dungeon: "подземелье", clash: "столкновение",
	encounter: "встреча", resource: "ресурс", armor: "броня", weapon: "оружие", enchant: "чары", section: "раздел",
	monster: "существо", event: "событие", player: "персонаж", stressor: "угроза", property: "свойство", potency: "мощь",
	zone: "зона", reagent: "реагент", state: "состояние",
};
function unlockType(type) {
	const [, hall, name] = /^(Hall )?(.+)$/.exec(type);
	const known = UNLOCK_TYPES[name.toLowerCase()];
	return known ? known + (hall ? " Чертога" : "") : undefined;
}

// Log entries are stored in their original form. Recognize only known message
// shapes at render time; do not replace arbitrary words inside game text.
export function translateLog(source, protectedNames = []) {
	if (current.value !== "ru" || typeof source !== "string") return source;
	const safeName = name => protectedNames.some(value => typeof value === "string" && normalized(value).toLowerCase() === normalized(name).toLowerCase());
	if (safeName(source)) return source;
	const whole = lookup(source);
	if (whole !== undefined) return whole;
	const name = value => safeName(value) ? value : lookup(value) ?? value.split(/(,\s+)/).map(part => safeName(part) ? part : lookup(part) ?? part).join("");
	return source.split(/(\r?\n)/).map(line => {
		if (safeName(line)) return line;
		let m;
		if ((m = /^(.+?) Unlocked: (.+)$/.exec(line))) return `Открыто (${unlockType(m[1]) ?? name(m[1])}): ${name(m[2])}`;
		if ((m = /^(\d+)x (.+?) Unlocked(?:: (.+))?$/.exec(line))) return `Открыто: ${name(m[2])} ×${m[1]}${m[3] ? `: ${name(m[3])}` : ""}`;
		if ((m = /^Title Earned: (.+)$/.exec(line))) return `Получен титул: ${name(m[1])}`;
		if ((m = /^(.+) Level Up!$/.exec(line))) return `Новый уровень: ${m[1]}`;
		if ((m = /^(.+) Improved$/.exec(line))) return `Улучшено: ${name(m[1])}`;
		if ((m = /^(.+) Downgraded$/.exec(line))) return `Ухудшено: ${name(m[1])}`;
		if ((m = /^Leaving (.+)$/.exec(line))) return `Отступление из локации «${name(m[1])}»`;
		if ((m = /^(.+) hits (.+) for ([\d.,+-]+) damage$/i.exec(line))) return `${name(m[1])} наносит урон (${m[3]}): ${name(m[2])}`;
		if ((m = /^(.+) Is Immune To (.+)$/i.exec(line))) return `Невосприимчивость (${name(m[1])}): ${name(m[2])}`;
		if ((m = /^(.+) Resists (.+)$/i.exec(line))) return `Сопротивление (${name(m[1])}): ${name(m[2])}`;
		if ((m = /^(.+) is attacking$/i.exec(line))) return `Атакует: ${name(m[1])}`;
		if ((m = /^(.+) has raided your domain!$/i.exec(line))) return `Набег на ваши владения: ${name(m[1])}!`;
		if ((m = /^(.+) Slain$/i.exec(line))) return `Убито: ${name(m[1])}`;
		if ((m = /^ By (.+)$/.exec(line))) return ` Кем: ${name(m[1])}`;
		if ((m = /^(.+) cannot join (.+) due to overcrowding$/.exec(line))) return `${name(m[1])} не может присоединиться: в группе «${name(m[2])}» нет места`;
		if ((m = /^(.+) had a close call\.$/.exec(line))) return `${name(m[1])}: на волосок от гибели.`;
		if ((m = /^(.+) Encountered$/.exec(line))) return `Встреча: ${name(m[1])}`;
		if ((m = /^(.+) Steals (\S+) Life$/.exec(line))) return `${name(m[1])} похищает здоровье: ${m[2]}`;
		if ((m = /^(.+?) Casts (.+)$/.exec(line))) return `${name(m[1])} применяет: ${name(m[2])}`;
		if ((m = /^(.+?) Uses (.+)$/i.exec(line)) && (safeName(m[1]) || lookup(m[1]))) return `${name(m[1])} применяет: ${name(m[2])}`;
		if ((m = /^(.+?) Dodges (.+)$/.exec(line))) return `Уклонение (${name(m[1])}): ${name(m[2])}`;
		// Only a known state, so that descriptions are never cut in half.
		if ((m = /^(.+?) Is (.+)$/.exec(line)) && lookup(m[2])) return `Состояние (${name(m[1])}): ${lookup(m[2])}`;
		return lookup(line) ?? line;
	}).join("");
}
