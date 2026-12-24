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
/**
 * Information about current rollover object.
 */
export const RollOver = reactive({
	item: null,
	elm: null,
	title: null,
	source: null,
	text: null,
	consumedResources: new Set(),
	producedResources: new Set(),
	bothResources: new Set(),
});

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
	if (!it) return;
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

export const ItemOut = event => {
	if (event && event.target === RollOver.elm) {
		return;
	}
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

const COLUMN_WIDTH = 280;
const MIN_FONT_SIZE = 0.6;

/**
 * This fixes "Tooltip too long" by applying a column style to any window that's a bit too tall.
 * If the screen has no room for enough columns, the text is made smaller until everything is visible.
 * @param {HTMLElement} popup
 */
function fitPopup(popup) {
	const style = popup.style;
	// The reason for the default setters, is that without them, the popup gets an incorrect size.
	style.left = style.top = "0px";
	style.fontSize = "";
	style.columnCount = style.columnWidth = "auto";
	style.maxWidth = COLUMN_WIDTH + "px";
	if (popup.getBoundingClientRect().height < window.innerHeight * 0.85) return;

	const maxCols = Math.max(1, Math.floor(window.innerWidth / (COLUMN_WIDTH + 20)));
	const fits = () => popup.scrollHeight <= popup.clientHeight + 1 && popup.scrollWidth <= popup.clientWidth + 1;
	for (let size = 1; size >= MIN_FONT_SIZE; size -= 0.1) {
		style.fontSize = size + "em";
		for (let cols = 1; cols <= maxCols; cols++) {
			style.columnWidth = cols > 1 ? COLUMN_WIDTH + "px" : "auto";
			style.columnCount = cols > 1 ? cols : "auto";
			style.maxWidth = cols > 1 ? cols * (COLUMN_WIDTH + 20) + "px" : COLUMN_WIDTH + "px";
			if (fits()) return;
		}
	}
}

/**
 * Box for displaying item information.
 */
export default {
	data() {
		return RollOver;
	},

	updated() {
		// waiting for width to change before reposition.
		if (this.item || this.text) {
			fitPopup(this.$el);
			// the size is final only now, so the position must be calculated last.
			positionAt(this.$el, this.elm);
		}
	},
	components: { gdata: ItemView },
};
</script>

<template>
	<div class="item-popup" v-show="item != null || text != null">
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
	</div>
</template>

<style scoped>
.item-popup {
	background-color: var(--odd-list-color);
	z-index: 30001;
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
