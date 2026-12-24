import GDataView from "@/ui/items/gdata.vue";
import AttackView from "@/ui/items/attack.vue";
import DotView from "@/ui/items/dot-info.vue";
import InfoView from "@/ui/items/info-block.vue";

/**
 * The usual description of an item, for places other than the card under the pointer.
 * Some parts of the description read the owner of the item from that card. Here the owner is always the player.
 */
const parts = {};

const variant = (view, { methods, ...options } = {}) => ({
	...view,
	...options,
	components: { ...view.components, ...parts },
	methods: {
		...view.methods,
		// the rules for damage and healing are the same, but only damage works without the card.
		getRecoveryMult(it) {
			return this.getDamageMult(it);
		},
		getRecoveryBonus(it) {
			return this.getDamageBonus(it);
		},
		...methods,
	},
});

const info = variant(InfoView, {
	inject: { cardItem: { default: null } },
	methods: {
		processInfo() {
			const res = InfoView.methods.processInfo.call(this);
			this.item ??= this.cardItem;
			return res;
		},
	},
});
const attack = variant(AttackView);
const dot = variant(DotView);
const card = variant(GDataView, {
	// give the card a key: another item needs another card.
	provide() {
		return { cardItem: this.item };
	},
});

// the views contain each other.
Object.assign(parts, { info, attack, dot });
for (const view of [info, attack, dot, card]) Object.assign(view.components, parts, { gdata: card });

export default card;
