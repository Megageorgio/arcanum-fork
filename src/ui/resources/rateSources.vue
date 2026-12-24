<script>
import { rateSources, showRate } from "./rates.js";

/** Sources listed by name before the rest is summed up. */
const SHORT_LIST = 6;

/**
 * Change of a resource per second and what causes it.
 *
 * @property {GData} item
 * @property {boolean} all - list every source.
 */
export default {
	props: ["item", "all"],
	computed: {
		rates() {
			return rateSources(this.item, this.all ? Infinity : SHORT_LIST);
		},
		/** A lone base rate explains nothing more than the total. */
		detailed() {
			const { lines, rest } = this.rates;
			return Boolean(rest) || lines.length > 1 || (lines.length === 1 && lines[0].label !== "Base rate");
		},
		/** Income and expense only matter when both are there. */
		mixed() {
			return this.rates.income.max > 0 && this.rates.expense.min < 0;
		},
		empty() {
			return !this.rates.lines.length && !this.rates.rest;
		},
	},
	methods: {
		showRate,
		name({ label, source }) {
			return label ? this.$tr(label) : this.$trName(source, source.name.toString().toTitleCase());
		},
	},
};
</script>

<template>
	<div class="rates" v-if="!empty || all">
		<div class="row total">
			<span>{{ $tr("Total per second") }}</span>
			<span class="num">{{ showRate(rates.total) }}{{ $tr("/s") }}</span>
		</div>
		<template v-if="detailed">
			<template v-if="mixed">
				<div class="row">
					<span>{{ $tr("Income") }}</span>
					<span class="num">{{ showRate(rates.income) }}{{ $tr("/s") }}</span>
				</div>
				<div class="row">
					<span>{{ $tr("Expense") }}</span>
					<span class="num">{{ showRate(rates.expense) }}{{ $tr("/s") }}</span>
				</div>
			</template>
			<div class="sources">
				<div class="row" v-for="(line, i) in rates.lines" :key="i">
					<span>{{ name(line) }}</span>
					<span class="num">{{ showRate(line.value) }}{{ $tr("/s") }}</span>
				</div>
				<div class="row" v-if="rates.rest">
					<span>{{ $tr("Other sources") }}</span>
					<span class="num">{{ showRate(rates.rest) }}{{ $tr("/s") }}</span>
				</div>
			</div>
		</template>
	</div>
</template>

<style scoped>
.rates {
	margin: var(--sm-gap) 0;
}

.row {
	display: flex;
	justify-content: space-between;
	gap: 0.75em;
}

.row > span:first-child {
	min-width: 0;
	overflow-wrap: anywhere;
}

.num {
	flex: 0 0 auto;
	font-variant-numeric: tabular-nums;
}

.total {
	font-weight: bold;
}

.sources {
	margin-top: var(--tiny-gap);
	padding-top: var(--tiny-gap);
	border-top: 1px solid var(--separator-color);
	font-size: 0.9em;
}
</style>
