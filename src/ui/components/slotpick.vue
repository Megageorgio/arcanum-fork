<script>
import Game from "@/game";
import ItemsBase from "@/ui/itemsBase.js";
import { SET_SLOT, CLEAR_SLOT } from "@/events";

/**
 * Component to display a button to pick current slot item from all available slot items.
 * Extremely convoluted; clicking the button then displays a choice dialog through events.
 * @todo replace this entire component.
 */
export default {
	/**
	 * @property {string} pick - slot to pick item for. (slot is Vue reserved)
	 * @property {?string} title - name to display to user. defaults to pick.
	 * @property {?string} label - heading of the choice dialog when the caption is already drawn by the parent.
	 * @property {?Item[]} choices - list of items to filter. if not set, all game items are tested
	 * for a matching slot property.
	 * @property {?string} pickEvent - event to emit on item picked.
	 */
	props: ["pick", "nonetext", "title", "label", "choices", "pickEvent", "hideEmpty", "mustPay", "canRemove"],
	mixins: [ItemsBase],
	data() {
		return {
			pEvent: this.pickEvent || SET_SLOT,
			cur: Game.state.getSlot(this.pick),
		};
	},
	methods: {
		toggleChange() {
			this.changing = !this.changing;
		},
		select() {
			// @todo messy to emit. hard to config with Vue.
			this.emit("choice", this.avail, {
				cb: p => {
					if (p) {
						this.emit(this.pEvent, p);
						this.cur = Game.state.getSlot(this.pick);
					} else {
						this.emit(CLEAR_SLOT, this.pick);
						this.cur = Game.state.getSlot(this.pick);
					}
				},
				elm: this.$el,
				title: this.title || this.label || this.pick,
				mustPay: this.mustPay,
				canRemove: this.canRemove || false,
			});
		},
	},
	computed: {
		avail() {
			return this.choices
				? this.choices
				: Game.state.filterItems(v => v.slot === this.pick && !v.disabled && !v.locks && !v.locked);
		},
	},
};
</script>

<template>
	<div v-if="!hideEmpty || avail.length > 0">
		<span v-if="title">{{ $tr(title) }}:</span>
		<button
			type="button"
			class="task-btn"
			@mouseenter.capture.stop="itemOver($event, cur)"
			@click="select"
			:disabled="!avail.length > 0">
			{{ cur ? $trName(cur) : $tr(nonetext || "None") }}
		</button>
	</div>
</template>

<style scoped>
/* names of equipped things are wrapped between words, a word is only cut if it is wider than the column */
.task-btn {
	max-width: min(100%, 16rem);
	word-break: normal;
	overflow-wrap: break-word;
}
</style>
