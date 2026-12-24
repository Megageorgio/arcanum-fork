<script>
import Game from "@/game";
import ItemCard from "@/ui/safeguards/itemCard.js";
import Modal from "@/ui/safeguards/modal.vue";
import { wornLike } from "@/ui/safeguards/worn.js";

/**
 * Descriptions of an item and of a worn one, side by side. It doesn't tell which one is better.
 */
export default {
	props: { item: Object },
	emits: ["close"],
	components: { card: ItemCard, modal: Modal },
	data() {
		return { chosen: null };
	},
	computed: {
		worn() {
			return wornLike(Game.state.equip, this.item);
		},
		/** With several worn items the player chooses. */
		other() {
			return this.worn.length > 1 ? (this.worn.find(it => it.id === this.chosen) ?? null) : (this.worn[0] ?? null);
		},
	},
};
</script>

<template>
	<modal wide :title="$tr('Compare With Equipped')" @close="$emit('close')">
		<div v-if="worn.length > 1" class="choice" role="group" :aria-label="$tr('Compare with:')">
			{{ $tr("Compare with:") }}
			<button
				type="button"
				v-for="(it, ind) in worn"
				:key="it.id"
				:class="{ selected: it === other }"
				:aria-pressed="it === other"
				@click="chosen = it.id">
				{{ ind + 1 }}. {{ $trName(it, it.name.toTitleCase()) }}
			</button>
		</div>
		<div class="cards">
			<div class="card">
				<div class="head">{{ $tr("Not Equipped") }}</div>
				<card :item="item" :key="item.id" />
			</div>
			<div class="card">
				<div class="head">{{ $tr("Equipped") }}</div>
				<card v-if="other" :item="other" :key="other.id" />
				<div v-else>{{ $tr(worn.length ? "Choose an equipped item above." : "This slot is empty.") }}</div>
			</div>
		</div>

		<template #buttons>
			<button type="button" @click="$emit('close')">{{ $tr("Close") }}</button>
		</template>
	</modal>
</template>

<style scoped>
.choice {
	margin-bottom: var(--md-gap);
}

.choice button {
	padding: var(--sm-gap) var(--md-gap);
}

.choice button.selected {
	background-color: #2884;
	border: 2px solid currentColor;
}

/* side by side even on a phone, one below the other with a large font */
.cards {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
	gap: var(--md-gap);
}

.card {
	min-width: 0;
	/* only words which don't fit into a whole line are broken */
	overflow-wrap: break-word;
	padding: var(--sm-gap);
	border: 1px solid var(--separator-color);
}

.head {
	margin-bottom: var(--sm-gap);
	border-bottom: 1px solid var(--separator-color);
	font-style: italic;
}

@media (max-width: 800px), (hover: none) {
	.choice button {
		min-height: 44px;
	}
}
</style>
