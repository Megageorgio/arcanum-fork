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

function lookup(source) {
	if (exact.has(source)) return exact.get(source);
	const trimmed = source.trim();
	if (!trimmed) return undefined;
	const match = exact.get(trimmed) ?? folded.get(normalized(trimmed).toLowerCase());
	if (match == null) return undefined;
	const start = source.indexOf(trimmed);
	return source.slice(0, start) + match + source.slice(start + trimmed.length);
}

export function translate(source, original = source) {
	if (current.value !== "ru" || typeof source !== "string") return original;
	return lookup(source) ?? (typeof original === "string" ? lookup(original) : undefined) ?? original;
}

// Match complete, known affixes on generated item names; don't guess where a
// material name or the output of a formula might begin or end.
export function translateItemName(source, original = source, instanced = false) {
	if (current.value !== "ru" || typeof source !== "string") return original;
	const direct = lookup(source);
	if (direct !== undefined) return direct;
	if (instanced) {
		const foldedName = source.toLowerCase();
		for (const { prefix, suffix, target } of itemPatterns) {
			if (source.length <= prefix.length + suffix.length || !foldedName.startsWith(prefix) || !foldedName.endsWith(suffix)) continue;
			const base = source.slice(prefix.length, source.length - suffix.length);
			return target.replace("%i", () => lookup(base) ?? base);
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
		if ((m = /^(.+?) Unlocked: (.+)$/.exec(line))) return `Открыто (${name(m[1])}): ${name(m[2])}`;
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
		return lookup(line) ?? line;
	}).join("");
}
