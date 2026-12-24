<script>
import { ResourceText } from "@/visuals/resourceHints.js";
import Game from "@/game";
import Attack from "@/ui/items/attack.vue";
import DamageMixin from "@/ui/items/damageMixin.js";
import Dot from "@/ui/items/dot-info.vue";
import RecoveryMixin from "@/ui/items/healingMixin.js";
import InfoBlock from "@/ui/items/info-block.vue";
import { CheckTypes } from "@/ui/items/infoBlock.js";
import Summon from "@/ui/items/summon.vue";
import ItemsBase from "@/ui/itemsBase.js";
import { formatNumber, precise } from "@/util/format";
import {
	ENCOUNTER,
	EXPLORE,
	MONSTER,
	ON_SUMMON,
	ON_HIT,
	ON_MISS,
	ON_EXPIRE,
	ON_DEATH,
	ON_APPLY,
	ON_CURE,
	ON_CONSUME,
	ON_REMOVE,
	GDATA_ATTACK_PROPERTIES,
	ATTACK_DESCRIPTIONS,
} from "@/values/consts";
import settings from "modules/settings.js";
import { OBSTACLE_TYPES, ATTRITION_TYPES } from "@/siege/zone";
import { rangeIsNotZero } from "@/util/util";
import Mod from "@/values/mods/mod";
import { propPaths } from "@/util/objecty";
import { inertNote, isInert } from "@/ui/items/inertEffects";

export default {
	name: "gdata",
	props: ["item"],
	mixins: [ItemsBase, DamageMixin(), RecoveryMixin()],
	components: {
		ResourceText,
		info: InfoBlock,
		attack: Attack,
		dot: Dot,
		summon: Summon,
	},
	methods: {
		precise,
		formatNumber,
		rangeIsNotZero,
		propPaths,
		/**
		 * Convert tag strings into viewable format.
		 * @param {string|string[]} t
		 * @returns {string|string[]}
		 */

		tagNames(t) {
			if (Array.isArray(t)) return t.map(this.tagNames, this);
			if (typeof t === "string" && t.substring(0, 2) === "t_") return t.slice(2).toTitleCase();
			return t.toTitleCase();
		},
		formatTime(millis) {
			if (millis < 0) millis = 0;
			let hr = Math.floor(millis / 3600000);
			let min = Math.floor(millis / 60000) % 60;
			let sec = Math.floor(millis / 1000) % 60;
			return `${(hr < 10 ? "0" : "") + hr}:${(min < 10 ? "0" : "") + min}:${(sec < 10 ? "0" : "") + sec}`;
		},
		only(onlybase) {
			let onlystring = "";
			let basestring = typeof onlybase === "string" ? onlybase.split(",") : onlybase;
			for (let o of basestring) {
				if (onlystring != "") onlystring = onlystring.concat(", ");
				o = game.state.tagSets[o] || o;
				if (o instanceof Object && o.name) {
					onlystring = onlystring.concat(o.name.toTitleCase());
				} else {
					onlystring = onlystring.concat(this.tagNames(o));
				}
			}
			return onlystring;
		},
		exclude(excludebase) {
			let excludestring = "";
			let basestring = typeof excludebase === "string" ? excludebase.split(",") : excludebase;
			for (let o of basestring) {
				if (excludestring != "") excludestring = excludestring.concat(", ");
				o = game.state.tagSets[o] || o;
				if (o instanceof Object && o.name) {
					excludestring = excludestring.concat(o.name.toTitleCase());
				} else {
					excludestring = excludestring.concat(this.tagNames(o));
				}
			}
			return excludestring;
		},
		nameFromId(id) {
			return Game.getData(id).name ?? id;
		},
		merge(dest, source) {
			for (var p in source) {
				const prop = source[p];

				if (prop instanceof Mod) {
					dest[p] = this.mergeMods(dest[p], prop);
					continue;
				}

				dest[p] ??= {};
				this.merge(dest[p], prop);
			}
		},
		mergeMods(dest, source) {
			dest ??= new Mod({ base: 0, basePct: 0 }, source.id, source.source);
			dest.base += source.base + source.mBase;
			dest.basePct += source.pctTot;
			return dest;
		},
	},
	beforeCreate() {
		this.player = Game.state.player;
		this.CheckTypes = CheckTypes;

		this.CONST = {
			ENCOUNTER,
			EXPLORE,
			MONSTER,
			ON_SUMMON,
			ON_HIT,
			ON_MISS,
			ON_EXPIRE,
			ON_DEATH,
			ON_APPLY,
			ON_CURE,
			ON_CONSUME,
			ON_REMOVE,
			GDATA_ATTACK_PROPERTIES,
			ATTACK_DESCRIPTIONS,
		};
	},

	computed: {
		attacksList() {
			return GDATA_ATTACK_PROPERTIES;
		},
		attackDescriptions() {
			return ATTACK_DESCRIPTIONS;
		},
		name() {
			return this.item.sname || this.item.name.toTitleCase();
		},
		damage() {
			return this.getDamage(this.item);
		},
		healing() {
			return this.getRecovery(this.item, "healing");
		},
		restore() {
			return this.getRecovery(this.item, "restore");
		},
		sellPrice() {
			return Game.sellPrice(this.item);
		},
		inertNote() {
			return inertNote(this.item.id);
		},
		/** Whether something is left to list under the heading. */
		hasMods() {
			const mod = this.item.mod;
			return !!mod && Object.keys(mod).some(path => !isInert(path.split(".")[0]));
		},

		nextImprove() {
			return this.nextAt > 0 ? this.nextAt : this.nextEvery;
		},

		/**
		 * Occurance of next 'every' improvement relative to cur value.
		 */

		nextEvery() {
			let v = Math.floor(this.item.value);
			var next = Number.MAX_VALUE;
			var f;
			for (let p in this.item.every) {
				var dist = p - (v % p);
				if (dist < next) {
					next = dist;
					f = p;
				}
			}
			return next !== Number.MAX_VALUE ? (f - next) / f : -1;
		},
		nextAt() {
			let v = this.item.value;
			// least upper bound.
			var sup = Number.MAX_VALUE;
			for (let p in this.item.at) {
				p = Number(p);
				if (p > v && p < sup) sup = p;
			}
			return sup > v && sup !== Number.MAX_VALUE ? sup : -1;
		},
		tags() {
			let tags = this.item.tags;
			if (!tags) return "";
			if (typeof tags === "string") tags = [tags];
			let names = [];
			for (var i = 0; i < tags.length; i++) {
				let tag = tags[i];
				tag = Game.state.tagSets[tag] || tag;
				if (tag == null || tag.hide) continue;
				if (tag instanceof Object && tag.name) {
					names.push(tag.name.toTitleCase());
				} else {
					names.push(this.tagNames(tag));
				}
			}
			return names.join(", ");
		},
		cdtags() {
			if (!this.item.tags) return null;
			let tags = this.item.tags;
			if (typeof tags === "string") tags = [tags];
			let names = [];
			for (var i = 0; i < tags.length; i++) {
				let tag = tags[i];
				tag = Game.state.tagSets[tag] || tag;
				if (tag == null || tag.hide || !tag.sharecd) continue;
				if (tag instanceof Object && tag.name) {
					names.push(tag.name.toTitleCase());
				} else {
					names.push(this.tagNames(tag));
				}
			}
			return names.join(", ");
		},
		cdRemain() {
			if (this.item.template) {
				let parentid = this.item.template;
				if (this.item.template.id) {
					parentid = this.item.template.id;
				}
				let parent = Game.state.getData(parentid);
				return parent.timer;
			} else {
				return this.item.timer;
			}
		},
		spendingRate() {
			let rate = this.item.rate.value;
			const values = this.spending(this.item);
			if (values.length === 0) return rate ? precise(rate, 1, 4) + this.$tr("/s") : "";
			else if (this.debugRateSetting) {
				let spendingStr = `<span class="calc-text">${precise(rate, 1, 4)}(R)`;
				values.forEach(obj => {
					spendingStr +=
						(obj.rate >= 0 ? ` + ` : ` - `) + precise(Math.abs(obj.rate), 1, 4) + `(${obj.name})`;
					rate += obj.rate;
				});
				spendingStr += `</span>    ${precise(rate, 1, 4)}${this.$tr("/s")}`;
				return spendingStr;
			} else {
				return (
					precise(
						values.reduce((sumRate, obj) => sumRate + obj.rate, rate),
						1,
						4,
					) + this.$tr("/s")
				);
			}
		},
		debugRateSetting() {
			return settings.get("debugRate");
		},
		itemSlot() {
			let slot = Game.getData(this.item.slot);
			return slot ? slot.name.toTitleCase() : this.item.slot.toString().toTitleCase();
		},
		restrate() {
			let value = this.getDummyDamage(this.item.restrate);
			return value > 0 ? "+" + precise(value, 1, 4) : precise(value, 1, 4);
		},
		attritionTypes() {
			return ATTRITION_TYPES;
		},
		obstacleTypes() {
			return OBSTACLE_TYPES;
		},
		conditionSummaryObject() {
			if (!this.item.appliedConditions) return null;
			const summary = {};
			for (const condition of this.item.appliedConditions) this.merge(summary, condition);
			return summary;
		},
	},
};
</script>

<template>
	<div class="item-info">
		<!-- Begin upper section of tooltip -->
		<span class="separate">
			<span class="item-name">{{ item.sname ? $tr(item.sname, name.toString().toTitleCase()) : $trName(item, name.toString().toTitleCase()) }}</span>
			<span>
				<span v-if="item.type === 'resource' || item.type === 'stat'">
					{{
						formatNumber(Math.floor(item.current)) +
						(formatNumber(item.max) ? " / " + formatNumber(item.max.value) : "")
					}}
				</span>
				<span v-else-if="item.type === 'furniture'">
					{{ $tr("max:") }} {{ item.max ? formatNumber(item.max.value) : item.repeat ? "&infin;" : 1 }}
				</span>
				<span v-else-if="item.type === 'upgrade' || item.type === 'task'">
					<br />
					<span v-if="item.value">{{ formatNumber(+item.value) }}</span>
					<span v-if="item.max">/ {{ formatNumber(+item.max) }}</span>
					<span v-else-if="item.type === 'upgrade'">/ 1</span>
				</span>

				<span v-if="item.type === 'locale' || item.type === 'dungeon'">
					<span v-if="item.value">{{ formatNumber(+item.value) }}</span>
					<span v-if="item.max">/ {{ formatNumber(+item.max) }}</span>
				</span>
				<span v-if="item.type === 'encounter'">
					<span v-if="item.value">{{ formatNumber(+item.value) }}</span>
				</span>
				<span v-if="item.type === 'spell' && item.owned === true && item.value >= 0">
					{{ formatNumber(+item.value) }}
				</span>
				<span v-if="item.sym">{{ item.sym }}</span>
			</span>
		</span>

		<div class="tight note-text" v-if="item.tags || item.hands">
			<span v-if="item.hands > 1">{{ $tr("Two-Handed") }} </span>{{ $trList(tags) }}
		</div>
		<span
			class="flex-right"
			v-if="
				item.rate &&
				(item.rate.value != 0 || item.convert || debugRateSetting) &&
				!(
					item.type == 'task' ||
					item.type == 'encounter' ||
					item.type == 'explore' ||
					item.type == 'dungeon' ||
					item.type == 'clash' ||
					item.type == 'locale' ||
					item.type == 'spell'
				)
			"
			v-html="spendingRate">
		</span>
		<span class="flex-right" v-if="item.restrate"> {{ restrate }}{{ $tr("/s (Downtime)") }} </span>
		<span
			class="flex-right"
			v-if="
				item.rate &&
				item.rate.value != 0 &&
				item.length > 0 &&
				(item.type == 'task' || item.type == 'encounter')
			">
			{{ $tr("Completion rate:") }} {{ precise(item.rate.value * 100) }}%
		</span>
		<div>
			<span class="separate">
				<span v-if="item.showLevel">{{ $tr("Level:") }} {{ item.showLevel() }}</span>
				<span v-else-if="item.level && item.type === 'encounter'">{{ $tr("Length:") }} {{ item.length }} </span>
				<span v-else-if="item.level">{{ $tr("Level:") }} {{ item.level }}</span>

				<span v-if="item.slot && item.type !== 'armor' && item.type !== 'weapon'"
					>{{ $tr("Slot:") }} {{ $tr(item.slot.toString().toTitleCase()) }}</span
				>
				<span v-else-if="item.slot">{{ $tr("Slot:") }} {{ $tr(itemSlot) }}</span>
				<span v-if="item.kind && (item.type === 'monster' || item.type === 'npc' || item.type === 'invader')">
					{{ $tr("Kind:") }} {{ $tr(item.kind.toTitleCase()) }}
				</span>
			</span>
			<span class="separate">
				<span v-if="item.regen && item.type !== 'player'">{{ $tr("Regen:") }} {{ item.regen }}</span>
				<span v-if="item.recharge && item.type !== 'player'">{{ $tr("Recharge:") }} {{ item.recharge }}</span>
			</span>

			<span v-if="item.enchants && item.enchants.max > 0">
				{{ $tr("Enchant Levels:") }} {{ item.enchants.value }} / {{ item.enchants.max }}
			</span>

			<span v-if="item.at && nextAt > 0" class="note-text">
				{{ $tr("Next Improvement:") }} {{ Math.round((100 * item.value) / nextAt) + "%" }}
			</span>
			<span v-else-if="item.every && nextEvery >= 0" class="note-text">
				{{ $tr("Next Improvement:") }} {{ Math.round(100 * nextEvery) + "%" }}
			</span>

			<div v-if="item.cd || cdRemain > 0" class="note-text">
				{{ $tr("Cooldown:") }} {{ cdRemain > 0 ? cdRemain.toFixed(2) + $tr(" Left", "Left") : item.cd + $tr("s") }}
			</div>
			<div v-if="cdtags" class="note-text">{{ $tr("Shares cooldown with:") }} {{ $trList(cdtags) }}</div>
			<div v-if="item.exclude" class="note-text">{{ $tr("Cannot be used with:") }} {{ $trList(this.exclude(item.exclude)) }}</div>
			<div v-if="+item.dist && item.type !== 'player' && item.type !== 'npc' && item.type !== 'monster'">
				{{ $tr("Distance:") }} {{ item.dist }}
			</div>
			<div v-if="+item.armor">{{ $tr("Armor:") }} {{ item.armor }}</div>
			<div v-if="+item.evasion">{{ $tr("Evasion:") }} {{ item.evasion }}</div>
			<div v-if="+item.shield">{{ $tr("Shield:") }} {{ item.shield }}</div>
			<div v-if="+item.damage && (!item.attack || item.attack.damage !== item.damage)">{{ $tr("Base damage:") }} {{ damage }}</div>
			<div v-if="+item.healing && (!item.attack || item.attack.healing !== item.healing)">{{ $tr("Healing:") }} {{ healing }}</div>
			<div v-if="+item.restore && (!item.attack || item.attack.restore !== item.restore)">{{ $tr("Restoration:") }} {{ restore }}</div>

			<div class="item-desc" v-if="item.desc"><ResourceText :text="$trLines(item.desc)" /></div>
			<div class="item-extdesc" v-if="item.extdesc"><ResourceText :text="$trLines(item.extdesc)" /></div>
		</div>

		<span v-if="item.length > 0 && item.type === 'task'">
			{{ $tr("Completion time:") }} {{ formatTime(((item.length - item.exp) * 1000) / item.rate) }}
		</span>
		<!-- End of upper section of tooltip -->
		<div v-if="item.type === 'invader' || item.type === 'invadertype'">
			<hr />
			<div v-for="attr in attritionTypes">
				<div v-if="item.resilience[attr]">
					<div v-if="item.resilience[attr].max >= 0">
						{{ $tr(attr.toTitleCase()) }}: {{ precise(item.resilience[attr]) }}/
						{{ precise(item.resilience[attr].max) }}
						<span v-if="rangeIsNotZero(item.attrition[attr])">
							{{ $tr("(loses") }} {{ item.attrition[attr].toString() }}{{ $tr("/s)") }}
						</span>
					</div>
					<div v-else-if="item.resilience[attr].max < 0">{{ $tr(attr.toTitleCase()) }}{{ $tr(": Unaffected") }}</div>
					<div v-else>{{ $tr(attr.toTitleCase()) }}: {{ precise(item.resilience[attr]) }}</div>
				</div>
			</div>
			<hr />
			<div v-for="obst in obstacleTypes">
				<div v-if="item.rates[obst].max <= 0">{{ $tr(obst.toTitleCase()) }}{{ $tr(": Unhindered") }}</div>
				<div v-else-if="item.zone?.length > 0 && item.zone.obstacle === obst">
					{{ $tr(obst.toTitleCase()) }}: {{ precise(item.progress) }}/{{ precise(item.zone.length) }} ({{
						item.rates[obst].toString()
					}}{{ $tr("/s)") }}
				</div>
				<div v-else>{{ $tr(obst.toTitleCase()) }}: {{ item.rates[obst].toString() }}{{ $tr("/s") }}</div>
			</div>
			<div v-if="item.spawns">
				<div class="info-sect">{{ $tr("Spawns with") }}</div>
				<div v-for="spawn of Object.keys(item.spawns)">{{ $tr(nameFromId(spawn)) }} (x{{ item.spawns[spawn] }})</div>
			</div>
			<div v-if="item.onSpawn?.result || item.onSpawn?.dot">
				<div class="info-sect">{{ $tr("On spawn") }}</div>
				<info v-if="item.onSpawn.result" :info="item.onSpawn.result" :checkType="CheckTypes.FULL" />
				<div v-if="item.onSpawn.dot" class="info-subsect">{{ $tr("Applies") }}</div>
				<dot v-if="item.onSpawn.dot" :dot="item.onSpawn.dot" :item="item" />
			</div>
			<div v-if="item.onRaid?.result || item.onRaid?.dot">
				<div class="info-sect">{{ $tr("On raid") }}</div>
				<info v-if="item.onRaid.result" :info="item.onRaid.result" :checkType="CheckTypes.FULL" />
				<div v-if="item.onRaid.dot" class="info-subsect">{{ $tr("Applies") }}</div>
				<dot v-if="item.onRaid.dot" :dot="item.onRaid.dot" :item="item" />
			</div>
			<div v-if="item.onDefeat?.result || item.onDefeat?.dot">
				<div class="info-sect">{{ $tr("On defeat") }}</div>
				<info v-if="item.onDefeat.result" :info="item.onDefeat.result" :checkType="CheckTypes.FULL" />
				<div v-if="item.onDefeat.dot" class="info-subsect">{{ $tr("Applies") }}</div>
				<dot v-if="item.onDefeat.dot" :dot="item.onDefeat.dot" :item="item" />
			</div>
			<div v-if="conditionSummaryObject">
				<div class="info-sect">{{ $tr("Currently applied conditions") }}</div>
				<info :info="conditionSummaryObject"></info>
			</div>
		</div>
		<div v-if="item.type === 'zone'">
			<hr />
			<div>{{ $tr(item.obstacle.toTitleCase()) }} {{ $tr("required:") }} {{ precise(item.length) }}</div>
		</div>
		<div v-if="item.siegemod && propPaths(item.siegemod).length">
			<div class="info-sect">{{ $tr("Modifications While Invading:") }}</div>
			<info :info="item.siegemod" />
		</div>
		<div v-if="item.conditions && propPaths(item.conditions).length > 0">
			<div class="info-sect">{{ $tr("Applies to invaders here") }}</div>
			<info :info="item.conditions" />
		</div>

		<div v-if="item.freeaction">{{ $tr("Using this does not take up an action") }}</div>
		<info
			v-if="item.need"
			:title='$tr("Need")'
			:require="true"
			:info="item.need"
			:text="item.needtext"
			:checkType="CheckTypes.NEED"
			:itemRef="item" />
		<info v-if="item.buy && !item.owned" :info="item.buy" :checkType="CheckTypes.COST" :title='$tr("Purchase Cost")' />
		<info v-if="item.cost" :info="item.cost" :checkType="CheckTypes.COST" :title='$tr("Cost")' />
		<info
			v-if="
				(item.sell || item.instanced || item.type === 'furniture') &&
				item.type !== 'player' &&
				item.type !== 'npc'
			"
			:info="sellPrice"
			:checkType="CheckTypes.FULL"
			:title='$tr("Sell")' />
		<info v-if="item.run" :info="item.run" :checkType="CheckTypes.COST" :title='$tr("Progress Cost")' rate="true" />
		<div v-if="item.attack">
			<div class="info-sect">{{ $tr("Attack") }}</div>
			<attack :item="item" class="info-subsubsect" />
		</div>
		<div v-for="attackType in attacksList">
			<div v-if="item[attackType]">
				<div v-if="item[attackType].name">
					<div class="info-sect">{{ $tr(attackDescriptions[attackType]) }}</div>
					<attack :item="item" :attacktype="attackType" class="info-subsubsect" />
				</div>
			</div>
		</div>
		<div v-if="item.conditiontext">
			<div class="info-sect">{{ $tr("Has a conditional effect:") }}</div>
			<div :class="{ failed: !item.conditionstatus }">
				{{ $tr(item.conditiontext) }}
			</div>
		</div>
		<div v-if="item.removedot">
			<div>{{ $tr("This dot will be removed") }}</div>
		</div>
		<div v-if="item.conditional?.onSuccess">
			<div class="info-subsect">{{ $tr("When condition is met") }}</div>
			<dot :dot="item.conditional.onSuccess" :item="item" />
		</div>
		<div v-if="item.conditional?.onFailure">
			<div class="info-subsect">{{ $tr("When condition is not met") }}</div>
			<dot :dot="item.conditional.onFailure" :item="item" />
		</div>
		<div v-if="item.effect">
			<div class="info-sect">{{ $tr("Effects:") }}</div>
			<info :info="item.effect" :text="item.effecttext" :rate="true" :checkType="CheckTypes.FULL" />
		</div>

		<div v-if="inertNote" class="warn-text">{{ $tr(inertNote) }}</div>
		<div v-if="hasMods || (item.alter && Object.keys(item.alter).length)">
			<div class="info-sect">{{ $tr("Modifications:") }}</div>
			<info v-if="hasMods" :info="item.mod" :text="item.modtext" />
			<info
				v-if="item.alter && Object.values(item.alter).length"
				:info="item.alter"
				:text="item.altertext"
				:separate="true" />
		</div>
		<div v-if="item.convert">
			<div v-if="!item.convert.singular" class="info-sect">
				{{ $tr("Conversion per") }} {{ item.sname ? $tr(item.sname, name.toString().toTitleCase()) : $trName(item, name.toString().toTitleCase()) }}
			</div>
			<div v-if="item.convert.singular" class="info-sect">
				{{ $tr("Constant conversion for") }} {{ item.sname ? $tr(item.sname, name.toString().toTitleCase()) : $trName(item, name.toString().toTitleCase()) }}
			</div>
			<div class="info-sect">{{ $tr("Input:") }}</div>
			<info
				:info="item.convert.input"
				:rate="item.perpetual > 0 || item.length > 0"
				:checkType="CheckTypes.COST" />
			<div class="info-sect">{{ $tr("Output:") }}</div>
			<info
				v-if="item.convert.output.effect && Object.values(item.convert.output.effect).length"
				:info="item.convert.output.effect"
				:rate="item.perpetual > 0 || item.length > 0"
				:checkType="CheckTypes.FULL" />
			<info
				v-if="item.convert.output.mod && Object.values(item.convert.output.mod).length"
				:info="item.convert.output.mod" />
		</div>
		<div v-if="item.summon">
			<div class="info-sect">{{ $tr("Summons:") }}</div>
			<summon :item="item" class="info-subsubsect" />
		</div>
		<div v-if="item.resurrect">
			<div class="info-sect">{{ $tr("Resurrects:") }}</div>
			<div v-if="item.resurrect.only">{{ $tr("Only:") }} {{ $trList(this.only(item.resurrect.only)) }}</div>
			<div v-if="item.resurrect.maxlevel">{{ $tr("Up to level") }} {{ item.resurrect.maxlevel }}</div>
			<div>{{ $tr("Up to") }} {{ item.resurrect.count || 1 }} {{ $tr("minions per cast") }}</div>
		</div>
		<div v-if="item.once">
			<div class="info-sect">{{ $tr("On First Completion:") }}</div>
			<info :info="item.once" :checkType="CheckTypes.FULL" />
			<div v-if="item.once.loot">
				<div class="info-sect">{{ $tr("Loot:") }}</div>
				<info :info="item.once.loot" :checkType="CheckTypes.FULL" />
			</div>
		</div>
		<div v-if="item.result">
			<div class="info-sect">{{ $tr("Results:") }}</div>
			<info :info="item.resulttext || item.result" :checkType="CheckTypes.FULL" />
		</div>
		<div>
			<div v-if="item.loot">
				<div class="info-sect">{{ $tr("Loot:") }}</div>
				<div v-if="item.type === CONST.MONSTER && !+item.value">{{ $tr("Kill to discover") }}</div>
				<div v-else-if="item.type === CONST.ENCOUNTER && !+item.value">{{ $tr("Complete to discover") }}</div>
				<div v-else-if="item.controller === CONST.EXPLORE && !+item.value">{{ $tr("Complete to discover") }}</div>
				<info v-else :info="item.loottext || item.loot" :checkType="CheckTypes.FULL" />
			</div>
		</div>

		<div v-if="item.use">
			<div class="info-sect">{{ $tr("When used:") }}</div>
			<div class="info-subsubsect">
				<info :info="item.use" :separate="true" />
			</div>
		</div>

		<div v-if="item.runmod && Object.values(item.runmod).length">
			<div class="info-sect">{{ $tr("Modifications While Progressing:") }}</div>
			<info :info="item.runmod" />
		</div>

		<div v-if="item.dot">
			<div class="info-sect">{{ $tr("Buffs:") }}</div>
			<dot :dot="item.dot" :item="item" class="info-subsubsect" />
		</div>

		<div v-if="item.lock">
			<div class="info-sect">{{ $tr("Locks:") }}</div>
			<info :info="item.lock" />
		</div>

		<div v-if="item.disable">
			<div class="info-sect">{{ $tr("Disables:") }}</div>
			<info :info="item.disable" />
		</div>

		<div v-if="item.enable">
			<div class="info-sect">{{ $tr("Enables:") }}</div>
			<info :info="item.enable" />
		</div>

		<div class="note-text" v-if="item.flavor">{{ $trLines(item.flavor) }}</div>
	</div>
</template>

<style scoped>
.tight {
	margin: 0;
	padding: 0;
}

div.item-desc {
	margin: 0.6em 0 0.9em;
	font-size: 0.96em;
	white-space: pre-wrap;
}

div.item-extdesc {
	margin: 0.6em 0 0.9em;
	font-size: 0.8em;
	white-space: pre-wrap;
}

.item-name {
	font-weight: bold;
}

.separate > span {
	margin-left: var(--sm-gap);
}

.failed {
	color: red;
}
</style>
