<script>
import Game from "@/game";
import { abbr } from "@/util/format";
import Settings from "modules/settings";

/**
 * Bar for quick-use items.
 */
export default {
	props: ["bars"],
	data() {
		return {
			// taps clear slots instead of using them. For touch screens, where the small cross is hard to hit.
			clearing: false,
			// whether the help of an empty bar is shown on a small screen.
			open: Settings.getSubVar("quickbar", "open") === true,
		};
	},
	watch: {
		hasItems(v) {
			if (!v) this.clearing = false;
		},
	},
	methods: {
		abbr: abbr,
		press(slot, ind) {
			if (this.clearing) this.bar.clear(ind);
			else this.emit("quickslot", slot);
		},
		toggleOpen() {
			this.open = Settings.setSubVar("quickbar", "open", !this.open);
		},
	},
	computed: {
		bar() {
			return this.bars.active;
		},
		slots() {
			return this.bar.slots;
		},
		hasItems() {
			return this.slots.some(v => v.item != null);
		},
	},
};
</script>

<template>
	<div class="quickbar" :class="{ clearing }" v-if="hasItems">
		<div
			class="quickslot"
			v-for="(it, i) in slots"
			:key="i"
			:class="['fill', it.item?.school ?? 'gray', it.item == null ? 'empty' : '']">
			<div
				v-if="it.item != null"
				@click="press(it, i)"
				@mouseenter.capture.stop="itemOver($event, it.item || it)"
				class="container">
				<div>{{ abbr(it) }}</div>
				<div class="remove" :title="$tr('Clear slot')" @click.stop="bar.clear(i)" />
			</div>
			<div class="container" v-else>{{ i != 9 ? i + 1 : 0 }}</div>
		</div>
		<button
			type="button"
			class="clear-mode"
			:class="{ on: clearing }"
			:aria-pressed="clearing"
			:aria-label="$tr('Clear slots')"
			:title="$tr('Clear slots')"
			@click="clearing = !clearing">
			X
		</button>
	</div>
	<div class="quickbar none" v-else>
		<p class="info-text keys">
			{{ $tr("Roll-over Item and hold {Shift} + {Number} to assign quickslot.") }}<br />
			{{ $tr("Press {Number} again to use quickslot Item.") }}
		</p>
		<div class="touch">
			<button type="button" class="open-help" data-inspect-pass :aria-expanded="open" @click="toggleOpen">
				{{ $tr("Quick slots are empty") }} {{ open ? "▼" : "▶" }}
			</button>
			<p class="info-text" v-if="open">
				{{ $tr("Press ? above and choose an action or an item. Its card has buttons for the quick slots.") }}
			</p>
		</div>
	</div>
</template>

<style scoped>
.quickbar {
	display: flex;
	flex-basis: 3em;
	width: 100%;
	flex-direction: row;
	justify-self: flex-end;
	z-index: 50;
	margin: 0;
}
.quickslot {
	/* all ten fit into a narrow window */
	min-width: min(2em, calc(10% - 2 * var(--sm-gap)));
	min-height: 2em;
	cursor: pointer;
	text-transform: capitalize;
	text-align: center;
	margin: var(--tiny-gap) var(--sm-gap) var(--sm-gap) var(--sm-gap);
	text-align: center;
	/** relative so remove button correctly placed. **/
	position: relative;
	font-size: xx-large;
	border: 1px solid var(--dark-border-color);
}
.darkmode .quickslot {
	border: 1px solid var(--light-border-color);
}

.container {
	width: 100%;
	height: 100%;
	padding: var(--tiny-gap);
}
.gray {
	background-color: #88888826;
}

.remove {
	position: absolute;
	border: none;
	top: 0;
	right: 0;
	margin: 0;
	padding: 0;
	background: #fff0;
	color: #000;
	opacity: 0.65;
	z-index: 10;
	min-height: 0.9em;
	min-width: 0.9em;
	font-size: 0.8rem;
	font-weight: bold;
}
.darkmode .remove {
	color: #fff;
}
.remove::after {
	content: "x";
}

.clear-mode,
.touch {
	display: none;
}

.clear-mode.on {
	border: 2px solid currentColor;
	font-weight: bold;
}

/* while clearing, the whole slot is the target: the cross only shows what a tap does */
.clearing .remove {
	pointer-events: none;
	opacity: 1;
}

.info-text {
	font-size: 1.2em;
	font-weight: bold;
	color: #07afcc;
	line-height: 1.4em;
	margin-left: 27.5%;
}

/* no keyboard at hand: no key hints, and every target is large enough for a finger */
@media (max-width: 800px), (hover: none) {
	.quickbar {
		flex-wrap: wrap;
		flex-basis: auto;
	}

	.quickbar.none {
		display: block;
	}

	.keys {
		display: none;
	}

	.touch {
		display: block;
	}

	.open-help {
		width: 100%;
		min-height: 44px;
		margin: 0;
	}

	/* the numbers of unused slots are only useful with a keyboard */
	.quickslot.empty {
		display: none;
	}

	.quickslot {
		display: flex;
		flex: 0 0 calc((100% - 44px) / 5 - 0.5em);
		min-width: 44px;
		min-height: 44px;
		margin: var(--tiny-gap);
		font-size: large;
	}

	.container {
		display: flex;
		align-items: center;
		justify-content: center;
		height: auto;
	}

	.quickbar:not(.clearing) .remove {
		display: none;
	}

	.clear-mode {
		display: block;
		flex: 0 0 44px;
		min-height: 44px;
		margin: var(--tiny-gap) 0 var(--tiny-gap) auto;
	}

	.info-text {
		margin: var(--sm-gap) 0 0;
		font-size: 0.9em;
	}
}
</style>
