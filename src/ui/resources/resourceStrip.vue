<script>
import Game from "@/game";
import ItemsBase from "@/ui/itemsBase";
import { formatNumber } from "@/util/format";
import { ResourceText } from "@/visuals/resourceHints.js";
import { Inspect } from "@/ui/inspect/inspect.js";
import { textScale } from "@/ui/discoveries/textScale.js";
import { panels } from "@/ui/panels/panels.js";
import { isFull } from "./limits.js";
import { MAX_PINS, loadPins, togglePin } from "./pins.js";

/** Same width as in main.css: below it the panels are stacked and scroll together. */
const NARROW = "(max-width: 800px)";

/** Always shown once unlocked. Names are the ones used by the bars. */
const VITALS = { hp: "life", barrier: "barrier", stamina: "Stamina", vigor: "vigor", mana: "mana" };

/** Endings for thousands, millions and so on. */
const SHORT = ["", "K", "M", "B", "T"];

/** Groups which are bars on the main panel. */
const GROUP_NAMES = {
	manas: "Prismatic Energies",
	specialty: "Specialties & Menaces",
	menace: "Specialties & Menaces",
};

/**
 * Narrow screens only: vitals and a few chosen resources which stay on top while the page scrolls.
 * A press opens the list of all resources, where the player picks which ones to keep here.
 *
 * @property {Resource[]} items
 * @property {object<string,boolean>} hide - entries the player removed from the resource list.
 */
export default {
	components: { ResourceText },
	props: ["items", "hide"],
	mixins: [ItemsBase],
	data() {
		return {
			narrow: false,
			open: false,
			panels,
			pins: loadPins(Game.state.pid),
		};
	},
	beforeCreate() {
		this.MAX_PINS = MAX_PINS;
	},
	created() {
		this.media = globalThis.matchMedia?.(NARROW);
		this.narrow = this.media?.matches ?? false;
		this.onMedia = e => {
			this.narrow = e.matches;
			this.open = false;
		};
	},
	mounted() {
		this.media?.addEventListener("change", this.onMedia);
	},
	beforeUnmount() {
		this.media?.removeEventListener("change", this.onMedia);
	},
	watch: {
		// the list must not come back open above the game.
		"panels.strip"() {
			this.open = false;
		},
	},
	computed: {
		vitals() {
			return Object.keys(VITALS)
				.map(id => Game.state.getData(id))
				.filter(it => it && !this.reslocked(it));
		},
		picked() {
			return this.pins.map(id => this.items.find(it => it.id === id)).filter(it => it && this.available(it));
		},
		pickedIds() {
			return this.picked.map(it => it.id);
		},
		/** Only evaluated while the list is open. */
		groups() {
			const groups = new Map();
			for (const it of this.items) {
				if (!this.available(it)) continue;
				const picked = this.pickedIds.includes(it.id);
				if (this.hide[it.id] && !picked) continue;
				const title = it.group || (it.tags ? it.tags[0] : "other");
				if (title === "t_endurance") continue;
				// menaces are only shown while there are any.
				if (title === "menace" && !(it.value > 0) && !picked) continue;
				const name = GROUP_NAMES[title] ?? title;
				if (!groups.has(name)) groups.set(name, []);
				groups.get(name).push(it);
			}
			return [...groups];
		},
	},
	methods: {
		isFull,
		available(it) {
			return !this.reslocked(it) && !it.hide && !Object.hasOwn(VITALS, it.id);
		},
		label(it) {
			return Object.hasOwn(VITALS, it.id) ? this.$tr(VITALS[it.id]) : this.$trName(it, it.name);
		},
		amount(it) {
			return formatNumber(Math.max(Math.floor(+it.value), 0));
		},
		/** Amounts too long for a cell: 98,765,432 is 98.7M, never rounded up. The list and the card have all digits. */
		shortAmount(it) {
			const value = Math.max(Math.floor(+it.value), 0);
			if (value < (textScale.value > 100 ? 1e4 : 1e5)) return this.amount(it);
			const power = Math.floor(Math.log10(value) / 3);
			if (power >= SHORT.length) return value.toExponential(1).replace("+", "");
			const short = value / 1000 ** power;
			const digits = short < 10 ? 100 : short < 100 ? 10 : 1;
			return Math.floor(short * digits) / digits + SHORT[power];
		},
		limit(it) {
			return it.max && +it.max >= 0 ? formatNumber(+it.max) : "";
		},
		fill(it) {
			const max = it.max ? +it.max : 0;
			return max > 0 ? Math.min(Math.max((100 * it.value) / max, 0), 100) + "%" : null;
		},
		/** On a touch screen a press also counts as hovering: it must open the list, not a card above it. */
		over(event, it) {
			if (Inspect.active || !globalThis.matchMedia?.("(hover: none)").matches) this.itemOver(event, it);
		},
		toggle() {
			this.open = !this.open;
		},
		close() {
			if (!this.open) return;
			this.open = false;
			this.$refs.toggle.focus({ preventScroll: true });
		},
		pick(it) {
			this.pins = togglePin(Game.state.pid, this.pickedIds, it.id);
		},
	},
};
</script>

<template>
	<div class="res-strip" v-if="narrow && panels.strip" @keydown.esc="close">
		<div class="cells" @click="toggle">
			<div
				class="cell"
				v-for="it in vitals.concat(picked)"
				:key="it.id"
				@mouseenter.capture.stop="over($event, it)">
				<span class="cell-name"><ResourceText :resource="it.id" :text="label(it)" /></span>
				<span class="cell-amount"
					><span :class="{ 'at-limit': isFull(it) }">{{ shortAmount(it) }}</span></span
				>
				<span class="cell-bar" aria-hidden="true"><span v-if="fill(it)" :style="{ width: fill(it) }"></span></span>
			</div>
		</div>
		<button
			type="button"
			ref="toggle"
			class="toggle"
			data-inspect-pass
			:aria-expanded="open"
			:aria-label="$tr('All resources')"
			@click="toggle">
			{{ open ? "▲" : "▼" }}
		</button>

		<div class="all" v-if="open" role="region" :aria-label="$tr('All resources')">
			<div class="note">{{ $tr("Shown at the top") }}: {{ picked.length }}/{{ MAX_PINS }}</div>
			<div class="row" v-for="it in vitals" :key="it.id" @mouseenter.capture.stop="over($event, it)">
				<span class="row-name"><ResourceText :resource="it.id" :text="label(it)" /></span>
				<span class="row-amount">
					{{ amount(it) }}<template v-if="limit(it)">/<wbr />{{ limit(it) }}</template>{{ " " }}
					<small v-if="isFull(it)">{{ $tr("Full") }}</small>
				</span>
				<span class="pick"></span>
			</div>
			<template v-for="[name, list] in groups" :key="name">
				<div class="group-name">{{ $tr(name) }}</div>
				<div class="row" v-for="it in list" :key="it.id" @mouseenter.capture.stop="over($event, it)">
					<span class="row-name"><ResourceText :resource="it.id" :text="label(it)" /></span>
					<span class="row-amount">
						{{ amount(it) }}<template v-if="limit(it)">/<wbr />{{ limit(it) }}</template>{{ " " }}
						<small v-if="isFull(it)">{{ $tr("Full") }}</small>
					</span>
					<label class="pick">
						<input
							type="checkbox"
							:checked="pickedIds.includes(it.id)"
							:disabled="picked.length >= MAX_PINS && !pickedIds.includes(it.id)"
							:aria-label="$tr('Shown at the top') + ': ' + label(it)"
							@change="pick(it)" />
					</label>
				</div>
			</template>
		</div>
	</div>
</template>

<style scoped>
/* the strip is a child of the scrolled page, before the current section (order: -1) */
.res-strip {
	position: sticky;
	top: 0;
	order: -2;
	z-index: 20;
	display: flex;
	background-color: var(--background-color);
	border-bottom: 1px solid var(--separator-color);
	text-transform: capitalize;
}

.cells {
	flex: 1 1 0;
	min-width: 0;
	min-height: 44px;
	display: grid;
	/* in pixels: larger text must not add rows */
	grid-template-columns: repeat(auto-fit, minmax(62px, 1fr));
	cursor: pointer;
}

.cell {
	min-width: 0;
	padding: 2px 3px;
	display: flex;
	flex-direction: column;
	justify-content: center;
	line-height: 1.2;
}

.cell-name {
	font-size: 0.7em;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
}

.cell-amount {
	font-size: 0.85em;
	overflow: hidden;
	white-space: nowrap;
	font-variant-numeric: tabular-nums;
}

.cell-bar {
	height: 3px;
	margin-top: 1px;
	background-color: #8884;
}

.cell-bar > span {
	display: block;
	height: 100%;
	background-color: var(--quiet-text-color);
}

.at-limit {
	display: inline-block;
	border: 1px solid currentColor;
	border-radius: var(--tiny-radius);
	padding: 0 0.1em;
	line-height: 1.1;
}

.toggle {
	flex: 0 0 44px;
	min-height: 44px;
	margin: 0;
}

.all {
	position: absolute;
	top: 100%;
	left: 0;
	right: 0;
	max-height: 60vh;
	overflow-y: auto;
	overscroll-behavior: contain;
	background-color: var(--background-color);
	border-bottom: 2px solid var(--separator-color);
	padding: 0 var(--md-gap);
}

.note {
	padding: var(--sm-gap) 0;
	text-transform: none;
}

.group-name {
	font-weight: bold;
	border-bottom: 1px solid var(--separator-color);
	margin-top: var(--sm-gap);
}

.row {
	display: flex;
	align-items: center;
	gap: 0.5em;
	/* 44px for the checkbox and 1px for the border */
	min-height: 45px;
	border-bottom: 1px solid #8883;
}

.row-name {
	flex: 1 1 min-content;
	min-width: 40%;
	overflow-wrap: break-word;
}

/* the numbers take a second line before a name is cut inside a word: even 0.1px less would cut it */
.row-amount {
	flex: 0 1000000 auto;
	text-align: right;
	font-variant-numeric: tabular-nums;
}

.pick {
	flex: 0 0 44px;
	align-self: stretch;
	display: flex;
	align-items: center;
	justify-content: center;
}

.pick input {
	width: 20px;
	height: 20px;
	margin: 0;
}
</style>
