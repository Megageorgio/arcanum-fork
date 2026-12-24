import { reactive, toRaw } from "vue";
import Game from "@/game";
import Profile from "modules/profile";
import RevStat from "@/items/revStat";
import Stat from "@/values/rvals/stat";
import { HIGH_ESTIMATE_FLAG, LOW_ESTIMATE_FLAG } from "@/values/rvals/fvalue";
import { FP, TYP_FUNC, TYP_PCT, TYP_RANGE, TYP_RUN } from "@/values/consts";
import { precise } from "@/util/format";

/**
 * Where the change of a resource per second comes from.
 *
 * Follows Game.updateForDelta() without calling anything that changes the game. Every amount is a pair
 * { min, max }, because some effects are random. One-time costs, results and chances are not rates and are left out.
 */

const same = (a, b) => a != null && toRaw(a) === toRaw(b);
const span = (a, b = a) => (a <= b ? { min: a, max: b } : { min: b, max: a });
const plus = (a, b) => ({ min: a.min + b.min, max: a.max + b.max });
const ZERO = Object.freeze({ min: 0, max: 0 });
const isZero = v => !v || (v.min === 0 && v.max === 0);
const size = v => Math.abs(v.min + v.max);

/** Change per second described by a single value. */
function perSecond(e, times, params) {
	if (typeof e === "number") return span(e * times);
	if (e === null || typeof e !== "object" || e.type === TYP_PCT) return null;
	if (e.type === TYP_RANGE) return span(e.min * times, e.max * times);
	if (e.type === TYP_FUNC)
		return span(
			e.applyDummy({ ...params }, LOW_ESTIMATE_FLAG) * times,
			e.applyDummy({ ...params }, HIGH_ESTIMATE_FLAG) * times,
		);
	return e.isRVal ? span(e * times) : null;
}

/** Value of one effect key which targets the item. */
function effectValue(e, item, times, params) {
	const nested = e !== null && typeof e === "object" && !e.isRVal && e.type !== TYP_PCT;
	if (!nested) return perSecond(e, times, params);
	// { value, skipLocked }: the game does not multiply these by the amount of the source.
	if (e.skipLocked && (item.disabled === true || item.locks > 0 || item.locked !== false)) return null;
	return perSecond(e.value, 1, params);
}

/**
 * Change of the item caused by an effect which is applied all the time.
 * @param {number} times - how many times the effect is applied.
 */
export function effectRate(effect, item, times = 1, actor = null, target = null) {
	if (!effect) return null;
	if (Array.isArray(effect)) return effect.map(e => effectRate(e, item, times, actor, target) ?? ZERO).reduce(plus, ZERO);
	const hits = key => key === item.id || Boolean(item.hasTag?.(key));
	if (typeof effect === "string") return hits(effect) ? span(1) : null;
	if (typeof effect !== "object" || effect[TYP_PCT]) return null;

	const params = { [FP.GDATA]: Game.gdata, [FP.ITEM]: item, [FP.ACTOR]: actor, [FP.TARGET]: target };
	let sum = null;
	for (const key in effect) {
		const e = effect[key];
		let part = null;
		if (hits(key)) part = effectValue(e, item, times, params);
		else if ((key === "self" || key === "player") && e?.[item.id] != null && same(Game.state.player[item.id], item))
			part = effectValue(e[item.id], item, 1, params);
		if (part) sum = plus(sum ?? ZERO, part);
	}
	return sum;
}

/** Change of the item caused by a price which is paid all the time. */
export function priceRate(price, item, times = 1) {
	const paid = effectRate(price, item, times);
	// a reversed resource counts what is used up, so paying raises it.
	return paid && !(item instanceof RevStat) ? span(-paid.min, -paid.max) : paid;
}

const MOD_ID = /^(.+?)\.(?:mod|runmod|siegemod)(?:\.|$)/;

/**
 * Whatever applied a modifier. Lasting effects and running tasks only leave it in the id:
 * "effect.research.rate" and "task.runmod.research.rate".
 */
function modSource(mod) {
	const source = mod.source;
	if (source && typeof source === "object" && source.name) return source;
	const id = MOD_ID.exec(mod.id)?.[1];
	return id ? Game.getData(id) : Game.state.player.dots.find(d => String(mod.id).startsWith(d.id + "."));
}

/** Bought upgrades and completed tasks which are listed as possessions of the player, see allupgrades.vue. */
function isPossession(it) {
	if (!(it.value >= 1)) return false;
	const { upgrades, tasks } = Game.state;
	if (it.type === "upgrade") return upgrades.some(v => same(v, it));
	return it.type === "task" && it.max >= 1 && !it.morality && tasks.some(v => same(v, it));
}

/**
 * Sources which are counted, but not named: whatever is hidden, not unlocked, blocked or no longer available.
 * Stressors are flagged as hidden too, but the game lists them during an adventure.
 * Some upgrades and tasks block their own group once done, themselves included: the player still has and sees them.
 * Lasting effects have none of the locks, they are named as long as they are active.
 */
const isUnnamed = it =>
	!it?.name ||
	(it.hide === true && it.type !== "stress") ||
	it.locked === true ||
	it.disabled === true ||
	(it.locks > 0 && !isPossession(it));

/** Collects lines by source, income and expense apart. */
class Lines {
	constructor() {
		this.map = new Map();
		this.rest = ZERO;
		this.total = ZERO;
		this.income = ZERO;
		this.expense = ZERO;
	}

	/**
	 * @param {object|string} source - what causes the change, or a label to translate.
	 * @param {{min:number, max:number}} v
	 */
	add(source, v) {
		if (isZero(v)) return;
		this.total = plus(this.total, v);
		this.income = plus(this.income, { min: Math.max(v.min, 0), max: Math.max(v.max, 0) });
		this.expense = plus(this.expense, { min: Math.min(v.min, 0), max: Math.min(v.max, 0) });

		const isLabel = typeof source === "string";
		if (!isLabel && isUnnamed(source)) {
			this.rest = plus(this.rest, v);
			return;
		}
		const key = isLabel ? source : toRaw(source);
		const sides = this.map.get(key) ?? this.map.set(key, {}).get(key);
		const side = v.min + v.max < 0 ? "expense" : "income";
		if (sides[side]) sides[side].value = plus(sides[side].value, v);
		else sides[side] = { label: isLabel ? source : null, source: isLabel ? null : source, value: v };
	}

	/** @param {number} limit - the smallest changes above this count are summed up. */
	result(limit) {
		const all = [...this.map.values()].flatMap(sides => Object.values(sides));
		all.sort((a, b) => size(b.value) - size(a.value));
		const rest = all.slice(limit).reduce((sum, line) => plus(sum, line.value), this.rest);
		return {
			lines: all.slice(0, limit),
			rest: isNoise(rest, this) ? null : rest,
			total: this.total,
			income: this.income,
			expense: this.expense,
		};
	}
}

/** Leftovers of adding fractions. */
const isNoise = (v, { income, expense }) => size(v) <= 1e-6 * (size(income) + size(expense)) && v.max - v.min < 1e-9;

/** Splits the item's own rate. A percent bonus is shown as what it adds to the flat part. */
function addOwnRate(lines, item) {
	const rate = item.rate;
	const value = +rate;
	if (!value) return;
	const flat = rate instanceof Stat ? rate.base + rate.mBase : 0;
	// a rate held at its minimum can't be divided between the sources.
	if (!flat || Math.abs(flat * (1 + rate.mPct) - value) > 1e-9 * Math.abs(value)) return lines.add("Base rate", span(value));

	lines.add("Base rate", span(rate.base));
	let left = value - rate.base;
	for (const id in rate.mods) {
		const mod = rate.mods[id];
		if (!mod) continue;
		const part = (mod.countBonus || 0) + flat * (mod.countPct || 0);
		left -= part;
		lines.add(modSource(mod), span(part));
	}
	if (Math.abs(left) > 1e-6 * Math.abs(value)) lines.add(null, span(left));
}

/** Resources with an effect of their own. The lists are fixed while a game is loaded. */
let effectOwners = { state: null, items: [] };
function resourcesWithEffect() {
	const state = toRaw(Game.state);
	if (effectOwners.state !== state) {
		const lists = [state.resources, state.playerStats, state.stressors, Profile.hall?.resources];
		effectOwners = { state, items: lists.flatMap(list => (list ?? []).filter(it => it.effect)).map(it => reactive(it)) };
	}
	return effectOwners.items;
}

/** Same checks as Game.doConversions(). */
function converterWorks(it) {
	const { input, output, singular } = it.convert;
	// a singular conversion happens every tick, whatever its length: it has no rate.
	if (singular || it.locked !== false || it.disabled || !(it.value > 0) || !Game.canPay(input, +it.value)) return false;
	if (output.mod) return true;
	const effect = output.effect ?? {};
	return !Game.filled(
		Object.keys(effect).filter(key => effect[key].value != 0),
		it,
	);
}

/** What a running activity is called on the screen. */
const taskSource = a => (a.type === TYP_RUN ? a.item : (a.baseTask ?? a));

/**
 * @param {GData} item
 * @param {number} [limit] - how many sources to list.
 * @returns {{lines:{label:?string, source:?object, value:object}[], rest:?object, total:object, income:object, expense:object}}
 */
export function rateSources(item, limit = Infinity) {
	const state = Game.state;
	const { player, explore } = state;
	const lines = new Lines();

	const stopped = item.type === "resource" && (item.locked !== false || item.disabled || item.id === "space");
	if (item.rate && !stopped) addOwnRate(lines, item);

	for (const it of resourcesWithEffect()) {
		if (it.locked === false && !it.disabled) lines.add(it, effectRate(it.effect, item, +it.value));
	}
	for (const a of state.runner.actives) {
		lines.add(taskSource(a), priceRate(a.run, item));
		lines.add(taskSource(a), effectRate(a.effect, item));
	}
	if (explore.running && explore.enc && !same(explore.enc, explore.combat)) {
		lines.add(explore.enc, effectRate(explore.enc.effect, item));
	}
	for (const dot of player.dots) {
		lines.add(dot, effectRate(dot.effect, item, 1, dot.applier, player));
		if (dot.dotcondition) lines.add(dot, effectRate(dot.conditionaction?.effect, item, 1, dot.applier, player));
	}
	for (const it of state.converters) {
		if (!it.convert || !converterWorks(it)) continue;
		lines.add(it, priceRate(it.convert.input, item, +it.value));
		lines.add(it, effectRate(it.convert.output.effect, item, +it.value));
	}
	if (same(item, player.hp)) lines.add("regen", span(+player.regen || 0));
	if (same(item, player.barrier)) lines.add("recharge", span(+player.recharge || 0));
	if (item.restrate && !explore.running && player.restitems.some(it => same(it, item))) {
		const params = {
			[FP.CONTEXT]: player.context,
			[FP.GDATA]: player.context.gdata,
			[FP.ITEM]: item,
			[FP.ACTOR]: player,
			[FP.TARGET]: player,
		};
		lines.add("Downtime", perSecond(item.restrate, 1, params));
	}
	return lines.result(limit);
}

const signed = v => {
	const text = precise(Math.abs(v), 2, 4);
	return text === "~0" || !v ? String(text) : (v > 0 ? "+" : "-") + text;
};
/** For example "+0.5" or "-1 ~ +2". */
export const showRate = ({ min, max }) => (max - min < 1e-9 ? signed(max) : `${signed(min)} ~ ${signed(max)}`);
