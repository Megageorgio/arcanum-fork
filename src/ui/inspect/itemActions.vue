<script>
import { abbr } from "@/util/format";
import { canFavourite, canSlot, isFavourite, slotList, toggleFavourite, toggleSlot } from "./quickActions.js";

/**
 * Buttons of a pinned card: the ten quick slots and the Favourites list.
 */
export default {
	props: ["item"],
	computed: {
		slots() {
			return canSlot(this.item) ? slotList(this.item) : null;
		},
		canFavourite() {
			return canFavourite(this.item);
		},
		favourite() {
			return isFavourite(this.item);
		},
	},
	methods: {
		abbr,
		toggleSlot,
		toggleFavourite,
		slotLabel({ num, slot }) {
			return `${this.$tr("Quick slot")} ${num}: ${slot.item ? this.$trName(slot.item, slot.name) : this.$tr("Empty")}`;
		},
	},
};
</script>

<template>
	<div class="item-actions" v-if="slots || canFavourite">
		<template v-if="slots">
			<div class="label">{{ $tr("Put into a quick slot") }}</div>
			<div class="slots">
				<button
					type="button"
					v-for="s in slots"
					:key="s.num"
					:class="{ on: s.mine }"
					:aria-pressed="s.mine"
					:aria-label="slotLabel(s)"
					:title="slotLabel(s)"
					@click="toggleSlot(item, s.num)">
					{{ s.num }}<small>{{ s.slot.item ? abbr(s.slot) : "–" }}</small>
				</button>
			</div>
		</template>
		<button
			type="button"
			class="favourite"
			v-if="canFavourite"
			:class="{ on: favourite }"
			:aria-pressed="favourite"
			@click="toggleFavourite(item)">
			{{ $tr(favourite ? "Remove from favourites" : "Add to favourites") }}
		</button>
	</div>
</template>

<style scoped>
.item-actions {
	clear: both;
	padding: var(--sm-gap) var(--md-gap) var(--md-gap);
	border-top: 1px solid var(--separator-color);
}

.slots {
	display: grid;
	grid-template-columns: repeat(5, minmax(44px, 1fr));
	gap: 4px;
	margin: var(--sm-gap) 0;
}

button {
	min-height: 44px;
	margin: 0;
	border-width: 2px;
}

button small {
	display: block;
}

button.on {
	border-color: currentColor;
	font-weight: bold;
}

.favourite {
	width: 100%;
}
</style>
