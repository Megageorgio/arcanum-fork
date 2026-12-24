import fs from "fs";
import { Glob } from "glob";
import path from "path";

const KEY_ORDER = [
	// What it is - descriptors, many of them user facing
	"id",
	"ids",
	"alias",
	"name",
	"actname",
	"verb",
	"adj",
	"title",
	"sym",
	"difficulty",
	"desc",
	"extdesc",
	"actdesc",
	"emptyDesc",
	"damagedesc",
	"flavor",
	"flavor2",
	"log",
	"start",
	"note",
	"comment",
	"warn",
	"warnMsg",
	// Where it belongs
	"tags",
	"checkTags",
	"school",
	"kind",
	"obstacle",
	"group",
	"type",
	"dottype",
	"slot",
	"slotgroup",
	"material",
	"only",
	"parent",
	"morality",
	"wizardtier",
	"bundleUnlocks",
	"bundleName",
	"bundleVerbose",
	"keywords",
	"sortOrder",
	// How to use it
	"locked",
	"owned",
	"require",
	"need",
	"needtext",
	"caststoppers",
	"fill",
	"exclude",
	"max",
	"repeat",
	"buy",
	"craftcostmult",
	"priceMod",
	"cost",
	"run",
	"cd",
	// Baseline
	"targets",
	"maxTargets",
	"targetspec",
	"affectedby",
	"notaffectedby",
	"condition",
	"dotcondition",
	"summoncondition",
	"conditiontext",
	"summonconditiontext",
	"strict",
	"weight",
	"%",
	"val",
	"value",
	"count",
	"quantity",
	"quantitypenalty",
	"repeathits",
	"length",
	"duration",
	"rate",
	"restrate",
	"level",
	"maxlevel",
	"range",
	"hide",
	"noproc",
	"unique",
	"quest",
	"siege",
	"skipLocked",
	"suppressUnlock",
	"keep",
	"equip",
	"singular",
	"stat",
	"highest",
	"usepercentage",
	"applyinstanced",
	"consume",
	"freeaction",
	"perpetual",
	"reverse",
	"defeatstat",
	"color",
	"unit",
	"flags",
	"reverseDisplay",
	"sharecd",
	"stack",
	"dist",
	"power",
	"unreturnable",
	"bars",
	"enchants",
	"armor",
	"evasion",
	"shield",
	"damage",
	"healing",
	"restore",
	"tohit",
	"chaincast",
	"nodefense",
	"harmless",
	"unreflectable",
	"hp",
	"regen",
	"leech",
	"defense",
	"dodge",
	"barrier",
	"recharge",
	"immune",
	"vulnerable",
	"resist",
	"negate",
	"speed",
	"stat_thorns",
	"position",
	"zones",
	"solo",
	"resilience",
	"attrition",
	"rates",
	"potencies",
	"secondaryPotencies",
	// What does it do
	"runmod",
	"sell",
	"lock",
	"enable",
	"disable",
	"once",
	"effect",
	"result",
	"mod",
	"modtext",
	"siegemod",
	"convert",
	"resurrect",
	"summon",
	"use",
	"conditional",
	"action",
	"attack",
	"dot",
	"cure",
	"hits",
	"alter",
	"spawns",
	"spawnsWith",
	"conditions",
	"onSuccess",
	"onFailure",
	"onSummon",
	"onHit",
	"onMiss",
	"onDeath",
	"onApply",
	"onCure",
	"onConsume",
	"onRemove",
	"onExpire",
	"onSpawn",
	"onRaid",
	"onDefeat",
	"spells",
	"statedata",
	"boss",
	"encs",
	"loot",
	"acquire",
	"input",
	"output",
	// How does it improve
	"at",
	"every",
	// Top Level properties
	"core",
	"modules",
	"module",
	"author",
	"acknowledgment",
	"data",
	// Misc
	"titles",
	"prefix",
	"suffix",
	"combo",
];

const SKIP_SORT = {
	keywords: 1,
	buy: 1,
	cost: 1,
	run: 1,
	resist: 1,
	negate: 1,
	resilience: 1,
	rates: 1,
	runmod: 1,
	sell: 1,
	once: 1,
	effect: 1,
	result: 1,
	mod: 1,
	use: 1,
	alter: 1,
	spawnsWith: 1,
	obstacles: 1,
	attrition: 1,
	conditions: 1,
	statedata: 1,
	boss: 1,
	loot: 1,
	acquire: 1,
	input: 1,
	at: 2,
	every: 2,
	data: 1,
	titles: 1,
	combo: 1,
};

function skipLayers(key) {
	return SKIP_SORT[key] ?? 0;
}

const keyMapping = {};
const unsortedKeys = {};

KEY_ORDER.forEach((key, index) => {
	keyMapping[key] = index;
});

function sortAny(obj, skipLayer = 0) {
	if (!obj) return obj;
	if (Array.isArray(obj)) return obj.map(elem => sortAny(elem, skipLayer - 1));
	if (typeof obj === "object") return sortObjectKeys(obj, skipLayer);
	return obj;
}

function sortObjectKeys(obj, skipLayer) {
	if (skipLayer > 0) {
		for (const key of Object.keys(obj)) {
			obj[key] = sortAny(obj[key], skipLayer - 1 + skipLayers(key));
		}
		return obj;
	}

	const other = {};
	const categorized = {};

	for (const key of Object.keys(obj)) {
		const value = sortAny(obj[key], skipLayers(key));
		if (key in keyMapping) {
			categorized[key] = value;
		} else {
			other[key] = value;
		}
	}

	for (const key of Object.keys(other)) unsortedKeys[key] = true;

	const sortedKeys = Object.keys(categorized).sort((a, b) => keyMapping[a] - keyMapping[b]);
	let result = {};
	for (const key of sortedKeys) {
		result[key] = categorized[key];
	}
	result = { ...result, ...other };
	return result;
}

function prettyJsonStringify(value, level = 0) {
	if (!value) return JSON.stringify(value);

	const pad = n => "\t".repeat(n);

	if (Array.isArray(value)) {
		if (value.length === 0) return "[]";
		if (value.length === 1) return `[${prettyJsonStringify(value[0], level + 1)}]`;

		const body = value.map(item => pad(level + 1) + prettyJsonStringify(item, level + 1)).join(",\n");
		return `[\n${body}\n${pad(level)}]`;
	}

	if (typeof value === "object") {
		const entries = Object.entries(value);

		if (entries.length === 0) return "{}";
		if (entries.length === 1)
			return `{ ${JSON.stringify(entries[0][0])}: ${prettyJsonStringify(entries[0][1], level + 1)} }`;

		const body = entries
			.map(([key, val]) => `${pad(level + 1)}${JSON.stringify(key)}: ${prettyJsonStringify(val, level + 1)}`)
			.join(",\n");
		return `{\n${body}\n${pad(level)}}`;
	}

	return JSON.stringify(value);
}

function sortJsonFile(inputPath) {
	const content = fs.readFileSync(inputPath, "utf-8");
	const json = JSON.parse(content);
	const sorted = sortAny(json);
	fs.writeFileSync(inputPath, prettyJsonStringify(sorted));
}

async function sortJsonDirectory(inputDir) {
	const files = new Glob("**/*.json", { cwd: inputDir }).walkSync();
	let count = 0;

	for (const file of files) {
		const normalizedFile = file.replace(/\\/g, "/");
		const filePath = path.join(inputDir, normalizedFile);
		sortJsonFile(filePath);
		count++;
	}
	console.log(`Sorted ${count} files`);
}

const inputPath = process.argv[2];
if (!inputPath) {
	console.error("Usage: node scripts/keySort.js <file or directory>");
	process.exit(1);
}
const stats = fs.statSync(inputPath);

if (stats.isDirectory()) {
	sortJsonDirectory(inputPath).catch(console.error);
} else if (stats.isFile()) {
	sortJsonFile(inputPath);
	console.log(`Sorted ${inputPath}`);
} else {
	console.error("Invalid path: not a file or directory");
	process.exit(1);
}

if (Object.keys(unsortedKeys).length > 0) {
	console.log(`Unknown keys: [${Object.keys(unsortedKeys).join(",")}]`);
	process.exit(1);
}
