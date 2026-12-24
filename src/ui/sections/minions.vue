<script>
import Game from "@/game";

import ItemsBase from "@/ui/itemsBase";
import FilterBox from "@/ui/components/filterbox.vue";
import { move } from "@/util/array";

export default {
	data() {
		return {
			filtered: null,
		};
	},
	mixins: [ItemsBase],
	components: {
		filterbox: FilterBox,
	},
	computed: {
		allies() {
			return this.minions.allies;
		},

		inExplore() {
			return Game.state.explore.running;
		},

		/*items(){ return this.minions.filter( v=>v.value>=1 ); },*/

		rezList() {
			return Game.state.getTagSet("rez").filter(v => v.owned && !v.disabled);
		},

		minions() {
			return Game.state.minions;
		},
	},
	methods: {
		move: move,
		/**
		 * Get list of ressurect spells which can be applied to b.
		 * @param {Npc}
		 */
		rezzes(b) {
			return this.rezList.filter(v => v.canRez(b));
		},

		/**
		 * Use resurrect spell on minion.
		 * @param {Spell}
		 * @param {Npc}
		 */
		useRez(rez, b) {
			this.minions.rezTargets.push(b.id);
			if (Game.tryItem(rez) === false) this.minions.rezTargets.pop();
		},

		/**
		 * Toggle whether or not minion is an active ally.
		 */
		toggleActive(b) {
			this.minions.setActive(b, !b.active);
		},

		dismiss(b) {
			this.minions.remove(b);
		},

		/** @todo: shared display funcs. */
		toNum(v) {
			if (v === undefined || v === null) return 0;
			return (typeof v === "object" ? +v.value : v).toFixed(1);
		},
	},
};
</script>

<template>
	<div class="minions">
		<filterbox v-model="filtered" :items="this.minions.items" :min-items="10" />

		<div v-if="inExplore" class="warn-text">{{ $tr("Cannot change active minions while adventuring") }}</div>
		<div class="minion-title">
			<span>{{ $tr("Owned Minions:") }} {{ minions.count + " / " + Math.floor(minions.max) }}</span>
			<span>{{ $tr("Minions Levels:") }} {{ Math.floor(allies.used) + " / " + Math.floor(allies.max.value) }}</span>
		</div>

		<div class="char-list">
			<table>
				<tr>
					<th>{{ $tr("Order") }}</th>
					<th>{{ $tr("Creature") }}</th>
					<th class="num-align">{{ $tr("Level") }}</th>
					<th class="num-align">{{ $tr("Life & Barrier") }}</th>
					<th>{{ $tr("Actions") }}</th>
				</tr>
				<tr
					class="char-row"
					v-for="(b, ind) in filtered"
					:key="b.id"
					@mouseenter.capture.stop="itemOver($event, b)">
					<button
						type="button"
						v-if="filtered.length == minions.items.length"
						:disabled="!(ind > 0)"
						class="stop"
						@click="minions.items = move(minions.items, ind, -1)">
						↑
					</button>
					<button
						type="button"
						v-if="filtered.length == minions.items.length"
						:disabled="!(ind < minions.items.length - 1)"
						class="stop"
						@click="minions.items = move(minions.items, ind, 1)">
						↓
					</button>
					<th><input class="fld-name" type="text" v-model="b.name" /></th>
					<td class="num-align">{{ $tr("Lvl.") }}{{ b.level }}</td>
					<td class="num-align">
						<div>{{ toNum(b.hp) }} / {{ toNum(b.hp.max) }}</div>
						<div v-if="b.barrier.max > 0">{{ toNum(b.barrier) }} / {{ toNum(b.barrier.max) }}</div>
					</td>

					<td v-if="!b.alive">
						<span>{{ $tr("Dead") }}</span>
					</td>
					<td v-else>
						<button type="button" v-if="b.active" @click="toggleActive(b)" :disabled="inExplore">
							{{ $tr("Rest") }}
						</button>
						<button
							v-else
							type="button"
							@click="toggleActive(b)"
							:disabled="inExplore || !allies.canAdd(b)">
							{{ $tr("Activate") }}
						</button>
					</td>
					<td v-if="!b.alive">
						<!-- note this is a separate section from the one above -->
						<button
							type="button"
							class="rez"
							v-for="r in rezzes(b)"
							:key="r.id"
							:disabled="!r.canUse()"
							@click="useRez(r, b)">
							{{ $trName(r, r.name) }}
						</button>
					</td>
					<td>
						<confirm @confirm="dismiss(b)">{{ $tr("Dismiss") }}</confirm>
					</td>
				</tr>
			</table>
		</div>
	</div>
</template>

<style scoped>
div.minions .rez {
	text-transform: capitalize;
}

div.minions .minion-title {
	display: flex;
	min-width: 12rem;
	max-width: 50%;
	justify-content: space-between;
}

div.minions .warn-text {
	margin-bottom: var(--sm-gap);
}

div.minions {
	display: flex;
	flex-direction: column;
	padding-left: 1rem;
	padding-top: var(--tiny-gap);
	height: 100%;
}

.char-list {
	flex: 1;
	min-height: 0;
	overflow-y: auto;
}

table {
	border-spacing: var(--sm-gap) 0;
	border-collapse: collapse;
	row-gap: var(--sm-gap);
	column-gap: var(--md-gap);
}

tr:first-child th {
	border-bottom: 1pt solid black;
	margin: var(--sm-gap);
}

tr > th:first-of-type {
	text-align: left;
}

th {
	padding: var(--sm-gap) var(--md-gap);
}

td.num-align {
	padding: var(--md-gap);
}

@media (max-width: 800px) {
	div.minions {
		height: auto;
		padding-left: 0;
	}

	div.minions .minion-title {
		max-width: none;
		flex-wrap: wrap;
		gap: 0 var(--md-gap);
	}

	.char-list {
		flex: none;
	}

	/* one wrapped block per minion instead of a row wider than the screen. */
	table {
		display: block;
	}

	tr:not(.char-row) {
		display: none;
	}

	tr.char-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		border-bottom: 1px solid var(--separator-color);
	}

	tr.char-row .fld-name {
		width: 10rem;
	}
}
</style>
