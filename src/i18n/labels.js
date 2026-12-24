// Composite tooltip labels ("Max Head", "Temple ➢ Max Spirit") and generated value
// phrases. Everything here runs at render time: the English label stays the key.
import { language, translate } from "./display.js";

/** Separates the parts of a property path, so names never have to be guessed from spaces. */
export const SEP = "\u001F";
/** Marks a name chosen by the player. It is always shown as typed. */
export const OWN = "\u001E";
export const ARROW = "➢";

/** The English label of a path. */
export const plainPath = path => path.replaceAll(SEP, " ").replaceAll(OWN, "");

const isRu = () => language.value === "ru";
const own = (words, key) => (Object.hasOwn(words, key) ? words[key] : null);
const capital = text => text.replace(/\p{L}/u, letter => letter.toUpperCase());

/** Properties which describe the name standing before them. */
const QUALIFIERS = {
	max: "макс.",
	min: "мин.",
	existing: "уже имеющиеся",
	rate: "скорость",
	exp: "опыт",
	cost: "стоимость",
	buy: "цена покупки",
	sell: "цена продажи",
	run: "расход при выполнении",
	effect: "эффект",
	result: "результат",
	loot: "добыча",
	length: "длительность",
	level: "уровень",
	perpetual: "непрерывно",
	convert: "преобразование",
	input: "вход",
	output: "выход",
	attack: "атака",
	healing: "исцеление",
	damage: "урон",
	dot: "эффект",
	duration: "длительность",
	hits: "удары",
	summon: "призыв",
	count: "количество",
	cd: "перезарядка",
	timer: "таймер",
	bonus: "бонус",
	bonuses: "бонус урона",
	resist: "сопротивление",
	immunities: "иммунитет",
	immune: "иммунитет",
	vulnerable: "уязвимость",
	negate: "защита от состояния",
	conditions: "условия",
	"damage/s": "урон/с",
	skillprogress: "прогресс навыка",
};
/** Words whose meaning is only clear inside a path. */
const PATH_NAMES = { all: "всё" };
/** Who an attack or effect is aimed at. */
const TARGETS = {
	self: "применяющий",
	ally: "союзник",
	allies: "союзники",
	enemy: "противник",
	enemies: "противники",
	leader: "предводитель союзников",
	enemyleader: "предводитель противников",
	randomleader: "случайный предводитель",
	bothleaders: "оба предводителя",
	minion: "прислужник союзников",
	minions: "прислужники союзников",
	flunky: "прислужник противников",
	flunkies: "прислужники противников",
	otherminion: "другой прислужник союзников",
	otherminions: "другие прислужники союзников",
	nonleader: "любой, кроме предводителей",
	nonleaders: "все, кроме предводителей",
	random: "случайная цель",
	randomminion: "случайный прислужник",
	randomotherminion: "другой случайный прислужник",
	fixed: "заданная цель",
	all: "все",
	epicenter: "все, кроме применяющего",
	minionepicenter: "все прислужники, кроме применяющего",
	"friendly allies": "союзники",
};
/** These stand before the name they describe. */
const PREFIXES = new Set(["max", "min", "existing"]);

/**
 * @param {string} path - path built with SEP.
 * @param {string} original - English label, returned as is unless the language is Russian.
 */
export function translatePath(path, original = plainPath(path)) {
	if (!isRu()) return original;
	const groups = [];
	let names = [];
	let pending = [];
	const flush = () => {
		// "Summon Max 0": nothing follows the prefix, so it belongs to the name before it.
		if (pending.length && names.length) names.at(-1).notes.push(...pending);
		else if (pending.length) names.push({ text: "", notes: pending });
		pending = [];
		groups.push(
			names
				.map(({ text, notes }) => {
					const note = notes
						.join(", ")
						.replace("преобразование, вход", "вход преобразования")
						.replace(/преобразование, выход(, эффект)?/u, "выход преобразования");
					return text ? text + (note ? ` (${note})` : "") : capital(note);
				})
				.join(" — "),
		);
		names = [];
	};
	for (const raw of path.split(SEP)) {
		const part = raw.trim();
		if (!part) continue;
		if (part === ARROW) {
			flush();
			continue;
		}
		if (part.startsWith(OWN)) {
			names.push({ text: part.slice(OWN.length), notes: pending });
			pending = [];
			continue;
		}
		const key = part.toLowerCase();
		// position in a list: "Attack 0 Damage".
		if (/^\d+$/.test(part) && names.at(-1)?.notes.length) {
			names.at(-1).notes.push(names.at(-1).notes.pop() + " " + part);
			continue;
		}
		const qualifier = own(QUALIFIERS, key);
		if (qualifier === null) {
			const name = own(PATH_NAMES, key) ?? translate(part, null) ?? own(TARGETS, key) ?? part.toTitleCase?.() ?? part;
			names.push({ text: capital(name), notes: pending });
			pending = [];
		} else if (PREFIXES.has(key)) pending.push(qualifier);
		else if (names.length) {
			names.at(-1).notes.push(qualifier, ...pending);
			pending = [];
		} else {
			names.push({ text: "", notes: [qualifier, ...pending] });
			pending = [];
		}
	}
	flush();
	return groups.join(` ${ARROW} `).trim();
}

const CURVES = { linearly: "рост равномерный", slowly: "рост ускоряется", sharply: "рост замедляется" };
const NUM = "([^\\s()]+(?: & [^\\s()]+)?)";
const VALUE_PATTERNS = [
	[/ \(once\)$/u, () => " (однократно)"],
	[
		new RegExp(`^${NUM} at (\\S+) (linearly|slowly|sharply) increasing to ${NUM} total at (\\S+)`, "u"),
		(_, half, at, curve, full, end) => `${half} при ${at}, далее до ${full} при ${end} (${CURVES[curve]})`,
	],
	[/ \(cur: ([^()]*)\)/u, (_, now) => ` (сейчас: ${now})`],
	[/ per (\S+) amount/u, (_, step) => ` за ${step === "1" ? "каждую" : "каждые"} ${step} ед.`],
	[/ \(rounded (up|down)\)/u, (_, way) => ` (с округлением ${way === "up" ? "вверх" : "вниз"})`],
	[/ starting at (\S+)/u, (_, from) => `, начиная с ${from}`],
	[/ active at (\S+)/u, (_, from) => `, действует от ${from}`],
	[/ active past (\S+)/u, (_, from) => `, действует свыше ${from}`],
	[/ up to (\S+)/u, (_, to) => `, но не более чем за ${to} ед.`],
	[/ \(resulting in ([^()]*)\)/gu, (_, total) => ` (итого ${total})`],
];

/** Generated modifier descriptions, e.g. "1 per 10 amount (rounded down) up to 30 (resulting in 3)". */
export function translateValue(text) {
	if (!isRu() || typeof text !== "string") return text;
	const known = translate(text, null);
	if (known !== null) return known;
	return VALUE_PATTERNS.reduce((result, [pattern, to]) => result.replace(pattern, to), text);
}

/** Full text of a DisplayItem. */
export function describeItem(item) {
	const text = item.toString();
	if (!isRu() || typeof text !== "string") return text;
	const label = item.path ? translatePath(item.path, item.name) : translate(item.name);
	if (item.chance) {
		const { chance, luckChance, value } = item.chance;
		return `${label}: ${chance} (${luckChance}%)${value === null ? "" : `, количество: ${value}`}`;
	}
	if (!text.startsWith(item.name + ": ")) return text === item.name ? label : text;
	let value = text.slice(item.name.length + 2);
	const rate = item.isRate && value.endsWith("/s");
	if (rate) value = value.slice(0, -2);
	return `${label}: ${translateValue(value)}${rate ? translate("/s") : ""}`;
}

/**
 * Which targets an attack picks, by the effects they have.
 * @param {string} names - comma separated effects, or a condition text.
 */
export function describeAffected({ names, many, strict, all, afflicted }) {
	const every = many && Boolean(all) === !afflicted ? "any" : many && all ? "all" : many ? "one" : "";
	if (!isRu()) {
		const amount = { any: "any of ", all: "all of ", one: "at least one of ", "": "" }[every];
		return `, ${strict ? "only targeting" : "prioritizing"} those ${afflicted ? "" : "not "}affected by ${amount}${names}`;
	}
	const amount = { any: " (любой из)", all: " (все сразу)", one: " (хотя бы один из)", "": "" }[every];
	return `, ${strict ? "только" : "в первую очередь"} ${afflicted ? "с эффектом" : "без эффекта"}${amount}: ${names}`;
}

/** @param {string} target - target name used by the data, e.g. "enemyleader". */
export function describeTarget(target) {
	if (!isRu()) return target.toTitleCase();
	return own(TARGETS, target.trim().toLowerCase()) ?? translate(target, target.toTitleCase());
}

export function describeStatTarget({ stat, highest, percentage }) {
	if (!isRu()) return ` with ${highest ? "highest" : "lowest"} ${stat}${percentage ? " percentage" : ""}`;
	return `, ${highest ? "наибольший" : "наименьший"} показатель: ${stat}${percentage ? " (в процентах)" : ""}`;
}

/** @param {?number} limit - the game treats a missing limit as 999, which means no limit. */
export function describeCure(limit, names) {
	const count = !limit || limit === 999 ? "♾️" : limit;
	if (isRu()) return `Снимает эффекты (не более ${count}): ${names}`;
	return `Cures up to ${count} ${count > 1 || count === "♾️" ? "instances" : "instance"} of ${names}`;
}
