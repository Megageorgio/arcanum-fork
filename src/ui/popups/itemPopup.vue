<script>
import Game from "@/game";

import ItemView from "ui/items/gdata.vue";
import { positionAt } from "@/ui/popups/popups.js";
import Char from "@/chars/char.js";
import { reactive } from "vue";
import settings from "@/modules/settings";
import TagSet from "@/composites/tagset";
import { TYP_FUNC, TYP_PCT, TYP_RANGE } from "@/values/consts";
import RevStat from "@/items/revStat";
import { HIGH_ESTIMATE_FLAG, LOW_ESTIMATE_FLAG } from "@/values/rvals/fvalue";
import ItemActions from "@/ui/inspect/itemActions.vue";
/**
 * Information about current rollover object.
 */
export const RollOver = reactive({
	item: null,
	elm: null,
	title: null,
	source: null,
	text: null,
	// a pinned card ignores the pointer until it is closed. The number tells one pinned card from the next.
	pinned: 0,
	consumedResources: new Set(),
	producedResources: new Set(),
	bothResources: new Set(),
});
let pins = 0;

let touching = false;
/**
 * A touch also sends the events of a mouse which comes to the element and stays there. The card would open
 * and cover the buttons around until the next press, so only a real pointer opens it. A touch has the "?" button.
 * @param {PointerEvent} event - pointerover, which comes before the events of the mouse.
 */
export const TrackPointer = event => {
	touching = event.pointerType === "touch";
};

// Determine the sign of an effect value: +1 positive, -1 negative, 0 ambiguous.
// After data parsing, plain numbers become Stat objects, strings become FValues or Ranges.
function effectSign(val) {
	if (typeof val === "number") return Math.sign(val);
	if (val.type === TYP_PCT) return 1;

	if (val.type === TYP_RANGE) {
		//we don't check for inverted ranges as those are already a fuckup.
		if (val.min >= 0) return 1;
		if (val.max < 0) return -1;
		return 0; // spans zero — both
	}
	if (!val?.isRVal) return null;
	if (val.type === TYP_FUNC) {
		let min = Math.sign(val.applyDummy({}, LOW_ESTIMATE_FLAG));
		let max = Math.sign(val.applyDummy({}, HIGH_ESTIMATE_FLAG));
		if (min >= 0 && max >= 0) return 1; //for functions we cannot assume positive direction
		if (min < 0 && max < 0) return -1;
		return 0; // spans zero — both
	}
	// Stat or other RValue: use valueOf
	return Math.sign(+val);
}

//  Adds the item to the set, assuming it exsits. Handles tagsets.
function addKeyToSet(item, key, target) {
	if (!item) return; //we do not entertain illegal items
	if (item instanceof TagSet) {
		// for tagsets, we need to add every item from a given tag to the highlights
		for (const it of item.items) target.add(it.id);
	} else target.add(key);
}

// Builds the lists of resources to indicate the highlights later
function setupResourceLists(item) {
	const state = Game.state;
	const consumed = new Set();
	const produced = new Set();
	const both = new Set();
	const propertySet = [
		{ prop: "cost", invert: true },
		{ prop: "buy", invert: true, ownedcheck: true },
		{ prop: "run", invert: true },
		{ prop: "result", invert: false },
		{ prop: "effect", invert: false },
	];
	for (const propobj of propertySet) {
		if (propobj.ownedcheck && item.owned) continue;
		let itemprop = propobj.prop;
		if (item[itemprop] && typeof item[itemprop] === "object") {
			for (const key of Object.keys(item[itemprop])) {
				let itemdata = state?.getData(key);
				let sign = effectSign(item[itemprop][key]);
				if (propobj.invert) sign *= -1;
				if (itemdata instanceof RevStat) sign *= -1;
				if (sign === null) continue;
				let target = sign > 0 ? produced : sign < 0 ? consumed : both;
				addKeyToSet(itemdata, key, target);
			}
		}
	}
	// as we need additional checks for these even existing, wrote em out manually.
	if (item.convert?.input && typeof item.convert?.input === "object") {
		for (const key of Object.keys(item.convert?.input)) {
			let itemdata = state?.getData(key);
			let sign = effectSign(item.convert?.input[key]);
			sign *= -1; //inputs are costs and are inverted
			if (itemdata instanceof RevStat) sign *= -1;
			if (sign === null) continue;
			let target = sign > 0 ? produced : sign < 0 ? consumed : both;
			addKeyToSet(itemdata, key, target);
		}
	}
	if (item.convert?.output.effect && typeof item.convert?.output.effect === "object") {
		for (const key of Object.keys(item.convert?.output.effect)) {
			let itemdata = state?.getData(key);
			let sign = effectSign(item.convert?.output.effect[key]);
			if (itemdata instanceof RevStat) sign *= -1;
			if (sign === null) continue;
			let target = sign > 0 ? produced : sign < 0 ? consumed : both;
			addKeyToSet(itemdata, key, target);
		}
	}

	for (let item of produced) {
		if (consumed.has(item)) both.add(item);
	}
	for (let item of both) {
		if (produced.has(item)) produced.delete(item);
		if (consumed.has(item)) consumed.delete(item);
	}

	return { consumed: consumed, produced: produced, both: both };
}

export const ItemOver = (evt, it, { source = Game.player, title = "", log = false } = {}) => {
	if (!it || RollOver.pinned) return;
	// inspecting and the keyboard send events of their own, which are not trusted.
	if (touching && evt.isTrusted) return;
	const next = {};
	if (it instanceof Object) next.item = it;
	else next.text = it.toString();
	next.elm = evt.currentTarget;
	next.source = it instanceof Char ? null : source;

	if (it && it.context) {
		next.context = it.context;
	} else if (next.source && next.source.context) {
		next.context = next.source.context;
	} else {
		console.warn("Item and Source don't have context. Defaulting to game.", it, source);
		next.context = Game;
	}

	next.title = title;
	next.log = log;
	const highlightResources = settings.getSubVars("highlightResources");
	const res =
		it && highlightResources
			? setupResourceLists(it)
			: { consumed: new Set(), produced: new Set(), both: new Set() };
	next.consumedResources = res.consumed;
	next.producedResources = res.produced;
	next.bothResources = res.both;
	Object.assign(RollOver, next);
};

/**
 * Pin the current card.
 * @returns {boolean} false if there is no card.
 */
export const PinItem = () => {
	if (RollOver.item == null && RollOver.text == null) return false;
	RollOver.pinned = ++pins;
	return true;
};

/**
 * @param {?Event} event - without an event the card is closed even if it is pinned.
 */
export const ItemOut = event => {
	if (event && (RollOver.pinned || event.target === RollOver.elm)) {
		return;
	}
	RollOver.pinned = 0;
	RollOver.item = null;
	RollOver.elm = null;
	RollOver.source = null;
	RollOver.title = null;
	RollOver.context = null;
	RollOver.text = null;
	RollOver.consumedResources = new Set();
	RollOver.producedResources = new Set();
	RollOver.bothResources = new Set();
};

/** Width of a column in rem: it grows together with the text. */
const COLUMN_WIDTH = 17.5;
const EDGE = 4;

/**
 * @param {HTMLElement} popup
 * @param {number} cols - columns the card has room for.
 * @returns {number} columns up to the last one with text.
 */
function usedColumns(popup, cols) {
	const step = popup.clientWidth / cols;
	const start = popup.getBoundingClientRect().left + popup.clientLeft;
	const range = document.createRange();
	const texts = document.createTreeWalker(popup.querySelector(".popup-content"), NodeFilter.SHOW_TEXT);
	let used = 1;
	while (texts.nextNode()) {
		if (!texts.currentNode.data.trim()) continue;
		range.selectNodeContents(texts.currentNode);
		for (const { left, width } of range.getClientRects()) {
			if (width > 0) used = Math.max(used, Math.floor((left - start) / step) + 1);
		}
	}
	return Math.min(used, cols);
}

/**
 * This fixes "Tooltip too long" by applying a column style to any window that's a bit too tall.
 * The text always keeps its size. If the screen has no room for enough columns, the card is cut
 * and tells how to pin it: a pinned card has a single column and scrolls.
 * Columns which stay empty are removed: the text may not flow into them, or only a margin does not fit.
 * @param {HTMLElement} popup
 * @param {boolean} pinned
 */
function fitPopup(popup, pinned) {
	const style = popup.style;
	const width = COLUMN_WIDTH * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
	popup.classList.remove("cut");
	// The reason for the default setters, is that without them, the popup gets an incorrect size.
	style.left = style.top = "0px";
	style.maxHeight = "";
	style.columnCount = style.columnWidth = "auto";
	style.maxWidth = width + "px";
	if (pinned || popup.getBoundingClientRect().height < window.innerHeight * 0.85) return;

	const maxCols = Math.max(1, Math.floor(window.innerWidth / (width + 20)));
	const fits = () => popup.scrollHeight <= popup.clientHeight + 1 && popup.scrollWidth <= popup.clientWidth + 1;
	const setColumns = cols => {
		style.columnWidth = cols > 1 ? width + "px" : "auto";
		style.columnCount = cols > 1 ? cols : "auto";
	};
	let cols = 0;
	let cut = true;
	while (cut && cols < maxCols) {
		setColumns(++cols);
		style.maxWidth = cols > 1 ? cols * (width + 20) + "px" : width + "px";
		cut = !fits();
	}
	const used = usedColumns(popup, cols);
	if (used < cols) {
		setColumns(used);
		// not narrower than the column was, or the same text would need more lines.
		style.maxWidth = used * (width + 20) + "px";
	}
	popup.classList.toggle("cut", cut);
}

/**
 * Box for displaying item information.
 */
export default {
	emits: ["close"],
	data() {
		return RollOver;
	},
	created() {
		// number of the pinned card which already has its place.
		this.placed = 0;
		this.returnFocus = null;
		this.onResize = () => {
			if (this.pinned) this.place();
		};
	},
	mounted() {
		window.addEventListener("resize", this.onResize);
	},
	beforeUnmount() {
		window.removeEventListener("resize", this.onResize);
	},

	updated() {
		if (this.pinned) {
			// a pinned card must not move while it is read.
			if (this.placed !== this.pinned) this.pinCard();
			return;
		}
		if (this.placed) this.unpinCard();
		// waiting for width to change before reposition.
		if (this.item || this.text) this.place();
	},
	methods: {
		isArray: Array.isArray,
		place() {
			const popup = this.$el;
			const { left, top } = popup.style;
			fitPopup(popup, Boolean(this.pinned));
			// the size is final only now, so the position must be calculated last.
			if (this.elm.isConnected) positionAt(popup, this.elm);
			else {
				// the element is gone, for example a sold item: stay in place.
				popup.style.left = Math.max(EDGE, Math.min(parseFloat(left), window.innerWidth - popup.offsetWidth - EDGE)) + "px";
				popup.style.top = Math.max(EDGE, Math.min(parseFloat(top), window.innerHeight - popup.offsetHeight - EDGE)) + "px";
			}
			// contents may grow later. They scroll instead of leaving the screen.
			if (this.pinned) popup.style.maxHeight = window.innerHeight - parseFloat(popup.style.top) - EDGE + "px";
		},
		pinCard() {
			const active = document.activeElement;
			if (!this.placed) this.returnFocus = active;
			this.placed = this.pinned;
			this.place();
			this.$el.scrollTop = 0;
			// arrows and Page Down scroll the card.
			this.$el.focus({ preventScroll: true });
		},
		unpinCard() {
			this.placed = 0;
			const active = document.activeElement;
			if (this.returnFocus?.isConnected && (!active || active === document.body || this.$el.contains(active)))
				this.returnFocus.focus({ preventScroll: true });
			this.returnFocus = null;
		},
	},
	components: { gdata: ItemView, itemActions: ItemActions },
};
</script>

<template>
	<div
		class="item-popup"
		:class="{ pinned }"
		v-show="item != null || text != null"
		data-inspect-pass
		tabindex="-1"
		:role="pinned ? 'dialog' : 'tooltip'"
		:aria-label="pinned ? $tr('Description') : null">
		<button
			type="button"
			class="card-close"
			v-if="pinned"
			:aria-label="$tr('Close')"
			:title="$tr('Close')"
			@click="$emit('close')">
			X
		</button>
		<div class="popup-content">
			<div v-if="title" class="pop-title">{{ $tr(title) }}</div>
			<template v-if="Array.isArray(item)">
				<div v-for="t in item" :key="t">{{ $tr(t.toString()) }}</div>
			</template>
			<template v-else>
				<gdata v-if="item" :item="item" />
			</template>
			<template v-if="text">
				<div style="white-space: pre-line">{{ log ? $trLog(text) : $trLines(text) }}</div>
			</template>
		</div>
		<itemActions v-if="pinned && item && !isArray(item)" :item="item" />
		<div class="cut-note" v-if="!pinned">
			<span class="keys">{{ $tr("Press I to pin and scroll") }}</span>
			<span class="touch">{{ $tr("Press ? above to pin and scroll") }}</span>
		</div>
	</div>
</template>

<style scoped>
.item-popup {
	background-color: var(--odd-list-color);
	z-index: 30001;
	outline: none;
}

.item-popup.pinned {
	pointer-events: auto;
	overflow-y: auto;
	overscroll-behavior: contain;
	max-height: 85%;
	width: max-content;
	min-width: min(17.5rem, calc(100vw - 8px));
	border-style: double;
	border-width: 4px;
}

.card-close {
	float: right;
	position: sticky;
	top: 2px;
	z-index: 1;
	min-width: 44px;
	min-height: 44px;
	margin: 2px;
}

.cut-note {
	display: none;
	position: absolute;
	left: 0;
	right: 0;
	bottom: 0;
	padding: var(--sm-gap) var(--md-gap);
	background-color: var(--odd-list-color);
	border-top: 1px solid var(--separator-color);
	font-weight: bold;
}

.cut .cut-note {
	display: block;
}

.cut-note .touch {
	display: none;
}

@media (hover: none) {
	.cut-note .keys {
		display: none;
	}

	.cut-note .touch {
		display: inline;
	}
}

/* leave a part of the game visible behind the card */
@media (max-width: 800px) {
	.item-popup.pinned {
		max-height: 65%;
	}
}

div.pop-title {
	font-weight: bold;
	border-bottom: 1px solid black;
	margin-bottom: var(--md-gap);
}

.popup-content {
	padding: var(--md-gap);
}
</style>
