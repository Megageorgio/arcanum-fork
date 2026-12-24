<script>
import { LogTypes } from "@/events";
import Game from "@/game";
import Settings from "modules/settings";
import { goTo, sectionTitle, targetOf } from "@/ui/discoveries/store.js";
import Recap from "@/ui/discoveries/recap.vue";
import { panels } from "@/ui/panels/panels.js";

/** Settings key. The types which are turned off are stored, so a new type is visible at first. */
const LOG = "log";

/**
 * Displays event output to user.
 */
export default {
	components: { recap: Recap },
	data() {
		let filter = 0;
		for (const p in LogTypes) {
			filter |= LogTypes[p];
		}
		filter &= ~Settings.getSubVar(LOG, "hidden");

		return {
			log: Game.log,
			LogTypes: LogTypes,
			filter: filter,
			showOptions: false,
			showRecap: false,
			panels,

			/**
			 * @property {string[]} exclude - types to exclude.
			 */
		};
	},
	methods: {
		changed(box) {
			if (box.checked) {
				this.filter = this.filter | box.value;
			} else {
				this.filter = ~box.value & this.filter;
			}
			let hidden = 0;
			for (const p in LogTypes) hidden |= LogTypes[p] & ~this.filter;
			Settings.setSubVar(LOG, "hidden", hidden);
			this.dispatch("save-settings");
		},

		goTo,
		sectionTitle,

		doOptions() {
			this.showOptions = !this.showOptions;
		},

		clearLog() {
			this.log.clear();
		},
	},
	computed: {
		visItems() {
			let all = this.log.items;

			let a = [];

			for (let i = all.length - 1; i >= 0; i--) {
				var it = all[i];
				if (!it.type || (this.filter & it.type) > 0) a.push({ it, target: targetOf(it) });
			}
			return a;
		},
	},
};
</script>

<template>
	<div class="log-view" v-show="panels.log">
		<div class="top-span">
			<button type="button" class="inline btn-sm" @click="clearLog">{{ $tr("Clear") }}</button>
			<button type="button" class="inline btn-sm" data-inspect-pass @click="showRecap = true">
				{{ $tr("Where I left off") }}
			</button>
			<recap v-if="showRecap" @close="showRecap = false" />
			<!--<button type="button" class="text-button" @click="doOptions">&#9881;</button>-->
			<span class="checks">
				<span v-for="(p, k) in LogTypes" :key="k">
					<input
						type="checkbox"
						:value="p"
						:id="elmId(k)"
						:checked="filter & p"
						@change="changed($event.target)" />
					<label :for="elmId(k)">{{ $tr(k.toString().toTitleCase()) }}</label>
				</span>
			</span>

			<div v-if="showOptions" class="options"></div>
		</div>

		<div class="outlog">
			<div
				class="log-item"
				v-for="({ it, target }, i) in visItems"
				:key="i"
				@mouseenter.capture.stop="itemOver($event, it?.tooltipString?.length ? it.tooltipString : '', { log: true })">
				<div>
					<button
						v-if="target"
						type="button"
						class="link log-title item-name"
						data-inspect-pass
						@click="goTo(target)">
						{{ $trLog(sectionTitle(it.title)) }}
					</button>
					<span v-else-if="it.title" class="log-title item-name">{{ $trLog(sectionTitle(it.title)) }}</span>
				</div>
				<span class="log-text">{{ $trLog(it.text) }}</span>
				<span class="num-align" v-if="it.count > 1">(x{{ it.count }})</span>
			</div>
		</div>
	</div>
</template>

<style scoped>
div.log-view {
	border-left: 1px solid var(--very-quiet-text-color);
	display: flex;
	flex-flow: column nowrap;
	margin-left: var(--md-gap);
	flex-basis: 20%;
	max-width: 14em;
	max-height: inherit;
	min-width: 8em;
	margin: 0;
}

div.log-view div.top-span {
	max-height: unset;
	border-bottom: 1px solid var(--separator-color);
	display: flex;
	/* the filters get their own line when their labels don't fit beside the button */
	flex-flow: row wrap;
	margin: var(--tiny-gap) 0;
	padding-bottom: var(--tiny-gap);
}

div.log-view div.top-span .checks {
	display: flex;
	flex-flow: row wrap;
	column-gap: var(--md-gap);
	flex: 1 1 auto;
	min-width: 0;
	align-content: center;
	font-size: 0.8em;
}

div.log-view div.top-span .checks span {
	white-space: nowrap;
}

div.log-view .outlog {
	display: flex;
	overflow-y: auto;
	flex-direction: column;
	max-height: unset;
	flex: 1;
	overflow-wrap: anywhere;
	font-size: var(--compact-small-font);
}
</style>
