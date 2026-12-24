<script>
import { markRaw } from "vue";
import Game from "@/game";
import Modal from "@/ui/safeguards/modal.vue";
import { fittingIncome, readSale, roundIncome, sameSale } from "@/ui/safeguards/sale.js";

/**
 * Question before a list of items is sold.
 * @emits sell - lines of the sale, only if they are still the ones which were shown.
 */
export default {
	/** @property {Item[]} items - items listed now, not a copy. */
	props: { items: Array },
	emits: ["sell", "close"],
	components: { modal: Modal },
	data() {
		return { sale: markRaw(readSale(Game, this.items)), changed: false };
	},
	methods: {
		round: roundIncome,
		resName(id) {
			const res = Game.getData(id);
			return res ? this.$trName(res, res.name.toTitleCase()) : id;
		},
		/** Changes every moment, so it is not a part of the sale. */
		fits: (id, amount) => fittingIncome(Game.getData(id), amount),
		count: count => (count > 1 ? ` (${Math.floor(count)})` : ""),
		confirm() {
			const now = readSale(Game, this.items);
			if (sameSale(this.sale, now)) {
				if (now.lines.length) this.$emit("sell", now.lines);
				this.$emit("close");
				return;
			}
			this.sale = markRaw(now);
			this.changed = true;
		},
	},
};
</script>

<template>
	<modal :title="$tr('Sell all listed items?')" @close="$emit('close')">
		<div v-if="changed" class="warn-text" role="alert">
			{{ $tr("The items or their prices have changed. Nothing was sold. Check the list again.") }}
		</div>
		<div>{{ $tr("Items to sell:") }} {{ sale.count }}</div>
		<div v-for="(amount, id) in sale.income" :key="id">
			<b>{{ resName(id) }}: {{ round(amount) }}</b>
			<span v-if="fits(id, amount) !== null" class="fits" :class="{ 'warn-text': fits(id, amount) < amount }">
				{{ $tr("Fits now:") }} {{ round(fits(id, amount)) }}
			</span>
		</div>
		<ul>
			<li v-for="line in sale.lines" :key="line.item.id">
				<span>{{ $trName(line.item, line.item.name.toTitleCase()) + count(line.count) }}</span>
				<span class="price" v-for="(amount, id) in line.income" :key="id">{{ resName(id) }}: {{ round(amount) }}</span>
				<!-- the game gives nothing for some items -->
				<span class="price" v-if="!Object.keys(line.income).length">{{ $tr("No payment") }}</span>
			</li>
		</ul>

		<template #buttons>
			<button type="button" :disabled="!sale.lines.length" @click="confirm">{{ $tr("Sell") }} ({{ sale.count }})</button>
			<button type="button" @click="$emit('close')">{{ $tr("Cancel") }}</button>
		</template>
	</modal>
</template>

<style scoped>
ul {
	margin: var(--md-gap) 0 0;
	padding: 0;
	list-style: none;
}

li {
	display: flex;
	flex-flow: row wrap;
	gap: 0 var(--md-gap);
	padding: var(--sm-gap);
}

li:nth-child(odd) {
	background: var(--odd-list-color);
}

.price {
	margin-left: auto;
}

.fits {
	margin-left: var(--md-gap);
}
</style>
