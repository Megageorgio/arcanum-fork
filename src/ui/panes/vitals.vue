<script>
import { ResourceText } from "@/visuals/resourceHints.js";
import ProgBar from "ui/components/progbar.vue";
import Running from "@/ui/panes/running.vue";
//import Mood from '@/ui/panes/items/mood.vue';
import Settings from "modules/settings";
import Game from "@/game";
import UIMixin from "@/ui/uiMixin";
import ItemBase from "@/ui/itemsBase";
import BackgroundSpecials from "@/ui/panes/backgroundSpecials";
import { RollOver } from "ui/popups/itemPopup.vue";
import { panels } from "@/ui/panels/panels.js";

/**
 * Player vital bars.
 */
export default {
	props: ["state"],
	mixins: [ItemBase, UIMixin, BackgroundSpecials],
	components: {
		ResourceText,
		progbar: ProgBar,
		running: Running,
	},
	data() {
		let ops = Settings.getSubVars("");
		if (!ops.hide) ops.hide = {};

		return {
			hide: ops.hide,
			panels,
		};
	},
	computed: {
		hp() {
			return this.state.getData("hp");
		},
		barrier() {
			return this.state.getData("barrier");
		},
		stamina() {
			return this.state.getData("stamina");
		},
		vigor() {
			return this.state.getData("vigor");
		},
		mana() {
			return this.state.getData("mana");
		},
		manaElementList() {
			return this.state.filterItems(it => it.hasTag("element") && !it.locked);
		},
		visManaElementList() {
			return this.manaElementList.filter(v => this.show(v)).sort((a, b) => a.sortOrder - b.sortOrder);
		},
		manaPrimalList() {
			return this.state.filterItems(it => it.hasTag("primal") && !it.locked);
		},
		visManaPrimalList() {
			return this.manaPrimalList.filter(v => this.show(v)).sort((a, b) => a.sortOrder - b.sortOrder);
		},
		manaFundamentalList() {
			return this.state.filterItems(it => it.hasTag("fundamental") && !it.locked);
		},
		visManaFundamentalList() {
			return this.manaFundamentalList.filter(v => this.show(v)).sort((a, b) => a.sortOrder - b.sortOrder);
		},
		specials() {
			return this.state.filterItems(it => it.hasTag("specialty") && !it.locked);
		},
		visSpecials() {
			return this.specials.filter(v => this.show(v));
		},
		menaces() {
			return this.state.filterItems(it => it.hasTag("menace") && it.value > 0);
		},
		visMenaces() {
			return this.menaces.filter(v => this.show(v));
		},
		labelManaElemental() {
			return this.visManaElementList.length > 0;
		},
		labelManaPrimal() {
			return this.visManaPrimalList.length > 0;
		},
		labelManaFundamental() {
			return this.visManaFundamentalList.length > 0;
		},
		labelSpecialMenace() {
			return this.visMenaces.length > 0 || this.visSpecials.length > 0;
		},
		showBarrier() {
			return this.show(this.barrier) && !this.barrier.locked;
		},
		showMana() {
			return this.show(this.mana) && !this.mana.locked;
		},
		labelManas() {
			return this.showMana || this.labelManaElemental || this.labelManaPrimal || this.labelManaFundamental;
		},
		hideTip() {
			return "Used to hide and unhide entries. This setting is retained between characters.";
		},
		consumedResourcesList() {
			return RollOver.consumedResources;
		},
		producedResourcesList() {
			return RollOver.producedResources;
		},
		bothResourcesList() {
			return RollOver.bothResources;
		},
	},
	methods: {
		vitalClass(resourceID) {
			return {
				"vital-consumed": this.consumedResourcesList.has(resourceID),
				"vital-produced": this.producedResourcesList.has(resourceID),
				"vital-both": this.bothResourcesList.has(resourceID),
			};
		},
	},
};
</script>

<template>
	<div class="vitals" :class="{ 'run-only': !panels.vitals }">
		<running class="run" :runner="state.runner" />
		<div class="config" v-show="panels.vitals">
			<button
				type="button"
				ref="btnHides"
				class="btnConfig"
				@mouseenter.capture.stop="itemOver($event, hideTip)"></button>
		</div>
		<!-- anything not a table is a headache -->
		<div class="statbars" v-show="panels.vitals" :style="getStyle">
			<div class="category-label">{{ $tr("Body") }}</div>
			<div class="hidable statbar" data-key="hp" v-show="show(hp)" :class="vitalClass('hp')">
				<span class="name"><ResourceText resource="hp" :text='$tr("life")' /></span>
				<span class="barspan">
					<progbar type="hp" :value="hp.valueOf()" :max="hp.max.value" @mouseenter="itemOver($event, hp)" />
				</span>
			</div>
			<div class="hidable statbar" data-key="barrier" v-show="showBarrier" :class="vitalClass('barrier')">
				<span class="name"><ResourceText resource="barrier" :text='$tr("barrier")' /></span>
				<span class="barspan">
					<progbar
						type="barrier"
						:value="barrier.valueOf()"
						:max="barrier.max.value"
						@mouseenter="itemOver($event, barrier)" />
				</span>
			</div>
			<div class="hidable statbar" data-key="stamina" v-show="show(stamina)" :class="vitalClass('stamina')">
				<span class="name"><ResourceText resource="stamina" :text='$tr("Stamina")' /></span>
				<span class="barspan">
					<progbar
						type="stamina"
						:value="stamina.valueOf()"
						:max="stamina.max.value"
						@mouseenter="itemOver($event, stamina)" />
				</span>
			</div>
			<div class="hidable statbar" data-key="vigor" v-show="show(vigor)" :class="vitalClass('vigor')">
				<span class="name"><ResourceText resource="vigor" :text='$tr("vigor")' /></span>
				<span class="barspan">
					<progbar
						type="vigor"
						:value="vigor.valueOf()"
						:max="vigor.max.value"
						@mouseenter="itemOver($event, vigor)" />
				</span>
			</div>
			<div class="category-label" v-show="labelManas">{{ $tr("Prismatic Energies") }}</div>
			<div class="hidable statbar" data-key="mana" v-show="showMana" :class="vitalClass('mana')">
				<span class="name"><ResourceText resource="mana" :text='$tr("mana")' /></span>
				<span class="barspan">
					<progbar
						type="mana"
						:value="mana.valueOf()"
						:max="mana.max.value"
						@mouseenter="itemOver($event, mana)" />
				</span>
			</div>
			<div class="subcategory-label" v-show="labelManaElemental">{{ $tr("Elemental") }}</div>
			<div
				class="hidable statbar fade-in"
				v-for="it in visManaElementList"
				:key="it.key"
				:data-key="it.id"
				:class="vitalClass(it.id)">
				<span class="name">{{ $trName(it, it.name) }}</span>
				<span class="barspan">
					<progbar
						:value="it.valueOf()"
						:type="it.id"
						:max="it.max.value"
						:color="it.color"
						@mouseenter="itemOver($event, it)" />
				</span>
			</div>
			<div class="subcategory-label" v-show="labelManaPrimal">{{ $tr("Primal") }}</div>
			<div
				class="hidable statbar fade-in"
				v-for="it in visManaPrimalList"
				:key="it.key"
				:data-key="it.id"
				:class="vitalClass(it.id)">
				<span class="name">{{ $trName(it, it.name) }}</span>
				<span class="barspan">
					<progbar
						:value="it.valueOf()"
						:type="it.id"
						:max="it.max.value"
						:color="it.color"
						@mouseenter="itemOver($event, it)" />
				</span>
			</div>
			<div class="category-label" v-show="labelManaFundamental">{{ $tr("Fundamental Energies") }}</div>
			<div
				class="hidable statbar fade-in"
				v-for="it in visManaFundamentalList"
				:key="it.key"
				:data-key="it.id"
				:class="vitalClass(it.id)">
				<span class="name">{{ $trName(it, it.name) }}</span>
				<span class="barspan">
					<progbar
						:value="it.valueOf()"
						:type="it.id"
						:max="it.max.value"
						:color="it.color"
						@mouseenter="itemOver($event, it)" />
				</span>
			</div>
			<div class="category-label" v-show="labelSpecialMenace">{{ $tr("Specialties & Menaces") }}</div>
			<div
				class="hidable statbar fade-in"
				v-for="it in visSpecials"
				:key="it.key"
				:data-key="it.id"
				:class="vitalClass(it.id)">
				<span class="name">{{ $trName(it, it.name) }}</span>
				<span class="barspan">
					<progbar
						:value="it.valueOf()"
						:type="it.id"
						:max="it.max.value"
						:color="it.color"
						@mouseenter="itemOver($event, it)" />
				</span>
			</div>
			<div
				class="hidable statbar"
				v-for="it in visMenaces"
				:key="it.key"
				:data-key="it.id"
				:class="vitalClass(it.id)">
				<span class="name">{{ $trName(it, it.name) }}</span>
				<span class="barspan">
					<progbar
						:value="it.valueOf()"
						:type="it.id"
						:max="it.max.value"
						:color="it.color"
						@mouseenter="itemOver($event, it)" />
				</span>
			</div>
		</div>
	</div>
</template>

<style scoped>
.vitals {
	text-transform: capitalize;
	width: 22rem;
	overflow-y: auto;
	overflow-x: hidden;
	display: flex;
	flex-direction: column;
}

.compact .vitals {
	font-size: 0.9em;
	width: 18rem;
}

/* without the bars, the running tasks stay as a low row: see .no-vitals in main.vue */
.vitals.run-only {
	width: auto;
}

.run-only .run {
	display: flex;
	flex-flow: row wrap;
	align-items: flex-start;
}

.run-only .run :deep(.separate-run) {
	flex: 0 1 auto;
}

/* equal columns: a changing percentage must not move the buttons */
.run-only .run :deep(.running) {
	flex: 1 1 16rem;
	min-width: 0;
	display: grid;
	grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
}

/* on narrow screens the whole page scrolls instead */
@media not all and (max-width: 800px) {
	/* the row grows upwards, so its buttons keep to the bottom edge, which does not move */
	.run-only .run {
		flex-wrap: wrap-reverse;
	}

	.run-only .run :deep(.running) {
		max-height: 25vh;
		overflow-y: auto;
	}
}

.category-label {
	font-weight: bold;
	text-align: center;
	border-bottom: 1px solid #0006;
}

.subcategory-label {
	text-align: center;
	border-bottom: 1px solid #0006;
}

.statbars {
	flex: 1;
}

/* a bar too narrow for its numbers takes the next line */
.vitals .statbars .statbar {
	flex-wrap: wrap;
}

.vitals .statbars .statbar .name {
	margin-inline: 0;
	min-width: min-content;
	overflow-wrap: break-word;
}

.vitals .statbars .statbar .name + .barspan {
	box-sizing: border-box;
	flex: 1 1 auto;
	width: auto;
	max-width: 100%;
}

.barspan :deep(.bar) {
	contain: none;
}

.vital-consumed {
	background-color: rgba(200, 50, 50, 0.25);
}

.vital-produced {
	background-color: rgba(50, 180, 50, 0.25);
}

.vital-both {
	background-color: rgba(200, 180, 50, 0.25);
}
</style>
