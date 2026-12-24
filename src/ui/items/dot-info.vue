<script>
import ItemsBase from "@/ui/itemsBase";
import InfoBlock from "@/ui/items/info-block.vue";
import DamageMixin from "@/ui/items/damageMixin.js";
import game from "@/game";
import Summon from "@/ui/items/summon.vue";
import RecoveryMixin from "@/ui/items/healingMixin.js";
import { defineAsyncComponent } from "vue";
import {
	TYP_PCT,
	ATTACK,
	ON_HIT,
	ON_MISS,
	ON_EXPIRE,
	ON_DEATH,
	ON_APPLY,
	ON_CURE,
	ON_CONSUME,
	ON_REMOVE,
	DOT_ATTACK_PROPERTIES,
	ATTACK_DESCRIPTIONS,
} from "@/values/consts";

/**
 * This is the dot InfoBlock in an info-popup, not the dotView in window.
 */
export default {
	props: ["dot", "title", "item", "target"],
	name: "dot",
	mixins: [ItemsBase, DamageMixin(), RecoveryMixin()],
	components: {
		gdata: defineAsyncComponent(() => import(/* webpackChunkName: "gdata-ui" */ "./gdata.vue")),
		info: InfoBlock,
		Summon,
		attack: defineAsyncComponent(() => import("./attack.vue")),
	},
	computed: {
		attacksList() {
			return DOT_ATTACK_PROPERTIES;
		},
		attackDescriptions() {
			return {
				attack: "Attack",
				onHit: "When struck directly",
				onMiss: "After dodging an attack",
				onExpire: "On expiration",
				onDeath: "When killed",
				onApply: "When applied",
				onCure: "When cured",
				onConsume: "When consumed",
				onRemove: "When removed by any means",
			};
		},

		percent() {
			return this.dot[TYP_PCT];
		},
		damage() {
			return this.getDamage(this.dot);
		},
		healing() {
			return this.getRecovery(this.dot, "healing");
		},
		restore() {
			return this.getRecovery(this.dot, "restore");
		},
		leech() {
			return this.dot.leech * 100 + "%";
		},
		name() {
			return this.dot.name || this.dot.id || this.item?.name;
		},
		potencyPrimary() {
			if (!this.dot?.potencies) return "";
			let potencystring = "";
			for (let a of this.dot.potencies) {
				if (potencystring != "") potencystring = potencystring.concat(", ");
				potencystring = potencystring.concat(game.state.getData(a).name.replace(" Potency", ""));
			}
			return potencystring;
		},
		potencySecondary() {
			if (!this.dot?.secondaryPotencies) return "";
			let potencystring = "";
			for (let a of this.dot.secondaryPotencies) {
				if (potencystring != "") potencystring = potencystring.concat(", ");
				potencystring = potencystring.concat(game.state.getData(a).name.replace(" Potency", ""));
			}
			return potencystring;
		},
		duration() {
			if (this.dot.duration) return this.dot.duration + "s";
			else return "♾️";
		},
	},
};
</script>

<template>
	<div class="dot">
		<div v-if="title" class="note-text">{{ $tr(title) }}:</div>

		<div v-if="Array.isArray(dot)">
			<div v-for="(dots, idx) in dot" :key="'dot-' + idx">
				<div v-if="idx !== 0" class="info-sect"></div>
				<dot-info :dot="dots" :item="this.item" :target="this.target" />
			</div>
		</div>
		<div v-else>
			<div v-if="name && item?.name !== name">
				<span>{{ $tr("Name:") }} </span><span>{{ $tr(name.toString().toTitleCase()) }}</span>
			</div>
			<div>
				<div v-if="!dot.damage && !dot.effect && !dot.mod && !name">
					<div v-if="dot.id">{{ $tr("Id:") }} {{ dot.id.toString().toTitleCase() }}</div>
				</div>
			</div>
			<div v-if="percent">
				<div>{{ $tr("Chance to apply:") }} {{ percent }}</div>
			</div>
			<div>
				<div v-if="displayDamage(dot)">
					<span>{{ $tr("Est. damage:") }} </span><span>{{ damage }}</span>
					<div v-if="dot.kind">{{ $tr("Damage Type:") }} {{ $tr(dot.kind.toString().toTitleCase()) }}</div>
					<div v-if="potencyPrimary.length > 0">{{ $tr("Primary Potencies:") }} {{ $trList(potencyPrimary) }}</div>
					<div v-if="potencySecondary.length > 0">{{ $tr("Secondary Potencies:") }} {{ $trList(potencySecondary) }}</div>
					<div v-if="dot.leech">{{ $tr("Returns") }} {{ leech }} {{ $tr("of damage as healing") }}</div>
					<div v-if="dot.nodefense">{{ $tr("Ignores defense") }}</div>
				</div>
				<div v-if="displayRecovery(dot, 'healing')">
					<span>{{ $tr("Est. healing:") }} </span><span>{{ healing }}</span>
					<div v-if="potencyPrimary.length > 0">{{ $tr("Primary Potencies:") }} {{ $trList(potencyPrimary) }}</div>
					<div v-if="potencySecondary.length > 0">{{ $tr("Secondary Potencies:") }} {{ $trList(potencySecondary) }}</div>
				</div>
				<div v-if="displayRecovery(dot, 'restore')">
					<span>{{ $tr("Est. restoration:") }} </span><span>{{ restore }}</span>
					<div v-if="potencyPrimary.length > 0">{{ $tr("Primary Potencies:") }} {{ $trList(potencyPrimary) }}</div>
					<div v-if="potencySecondary.length > 0">{{ $tr("Secondary Potencies:") }} {{ $trList(potencySecondary) }}</div>
				</div>
				<div>{{ $tr("Duration:") }} {{ duration }}</div>
			</div>
			<div v-if="dot.conditiontext">
				<div class="info-sect">{{ $tr("Has a conditional effect:") }}</div>
				<div>
					{{ $tr(dot.conditiontext) }}
				</div>
			</div>
			<div v-if="dot.removedot">
				<div>{{ $tr("This dot will be removed") }}</div>
			</div>
			<div v-if="dot.conditional?.onSuccess">
				<div class="info-subsect">{{ $tr("When condition is met") }}</div>
				<dot-info :dot="dot.conditional.onSuccess" :item="this.item" :target="this.target" />
			</div>
			<div v-if="dot.conditional?.onFailure">
				<div class="info-subsect">{{ $tr("When condition is not met") }}</div>
				<dot-info :dot="dot.conditional.onFailure" :item="this.item" :target="this.target" />
			</div>
			<div v-if="dot.effect">
				<div class="info-sect">{{ $tr("Effects") }}</div>
				<info :info="dot.effect" rate="true" />
			</div>
			<div v-if="dot.summon">
				<div class="info-sect">{{ $tr("Summons") }}</div>
				<Summon :item="dot" class="info-subsubsect" />
			</div>
			<div v-if="dot.mod">
				<div class="info-sect">{{ $tr("Modifications") }}</div>
				<info v-if="this.target === 'allies'" :info="dot.mod" :target="'friendly allies'" />
				<info v-else :info="dot.mod" :target="this.target" />
			</div>
			<div v-for="attackType in attacksList">
				<div v-if="dot[attackType]">
					<div class="info-sect">{{ $tr(attackDescriptions[attackType]) }}</div>
					<attack :item="dot" :attacktype="attackType" class="info-subsubsect" />
				</div>
			</div>
		</div>
	</div>
</template>
