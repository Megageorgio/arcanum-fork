<script>
import { ref } from "vue";
import Game from "@/game";
import { abbr } from "@/util/format";
import Settings from "modules/settings";
import { STORAGE_PREFIX } from "@/storageScope.js";

// A browser preference, like the text size: the same for all characters and never part of a save.
const storageKey = STORAGE_PREFIX + "arcanum.ui.quickbar";

function initialHidden() {
	try {
		return globalThis.localStorage.getItem(storageKey) === "hidden";
	} catch {
		return false;
	}
}
const barHidden = ref(initialHidden());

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
			// whether only the button which brings the bar back is shown. Number keys work either way.
			hidden: barHidden,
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
		toggleBar() {
			this.hidden = !this.hidden;
			// the bar must not come back with taps which clear slots.
			this.clearing = false;
			try {
				globalThis.localStorage.setItem(storageKey, this.hidden ? "hidden" : "shown");
			} catch {
				// The bar still hides when storage is disabled.
			}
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
	<div class="quickbar" :class="{ clearing, none: !hasItems, collapsed: hidden }">
		<template v-if="!hidden && hasItems">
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
		</template>
		<template v-else-if="!hidden">
			<p class="info-text keys">
				{{ $tr("Roll-over Item and hold Shift + Number to assign quickslot.") }}<br />
				{{ $tr("Press Number again to use quickslot Item.") }}
			</p>
			<div class="touch">
				<button type="button" class="open-help" data-inspect-pass :aria-expanded="open" @click="toggleOpen">
					{{ $tr("Quick slots are empty") }} {{ open ? "▼" : "▶" }}
				</button>
				<p class="info-text" v-if="open">
					{{ $tr("Press ? above and choose an action or an item. Its card has buttons for the quick slots.") }}
				</p>
			</div>
		</template>
		<div class="controls">
			<button
				v-if="hasItems && !hidden"
				type="button"
				class="clear-mode"
				:class="{ on: clearing }"
				:aria-pressed="clearing"
				:aria-label="$tr('Clear slots')"
				:title="$tr('Clear slots')"
				@click="clearing = !clearing">
				X
			</button>
			<!-- the same button in both states, so it keeps the keyboard focus -->
			<button
				type="button"
				class="toggle-bar"
				data-inspect-pass
				:aria-expanded="!hidden"
				:aria-label="$tr(hidden ? 'Show quick slots' : 'Hide quick slots')"
				:title="hidden ? null : $tr('Hide quick slots')"
				@click="toggleBar">
				{{ $tr(hidden ? "Show quick slots" : "Hide") }}
			</button>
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
/* only the button is left, the game gets the rest of the height */
.quickbar.collapsed {
	flex-basis: auto;
	padding-top: 0;
	padding-bottom: 0;
}

.controls {
	display: flex;
	flex: 0 0 auto;
	align-items: center;
	margin-left: auto;
}

.toggle-bar {
	margin: 0 0 0 var(--sm-gap);
	white-space: nowrap;
}

.quickslot {
	/* all ten fit into a narrow window, with the button beside them */
	min-width: min(2em, calc((100% - 5.5rem) / 10 - 2 * var(--sm-gap)));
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
		flex-wrap: nowrap;
	}

	.keys {
		display: none;
	}

	.touch {
		display: block;
		flex: 1 1 auto;
		min-width: 0;
	}

	.quickbar.none .controls {
		align-self: flex-start;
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
		flex: 0 0 calc((100% - 44px - 5rem) / 5 - 0.5em);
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
		margin: var(--tiny-gap) 0;
	}

	.info-text {
		margin: var(--sm-gap) 0 0;
		font-size: 0.9em;
	}
}
</style>
