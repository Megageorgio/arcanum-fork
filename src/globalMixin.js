import { defineAsyncComponent, toRaw } from "vue";
import Events from "@/events";
import Game from "@/game";
import { translate, translateItemName, translateLines, translateList, translateLog } from "@/i18n/display";
import { ItemOver } from "ui/popups/itemPopup.vue";

export default {
	components: {
		Confirm: defineAsyncComponent(() => import("./ui/components/confirm.vue")), // Lazy-load Confirm component
	},
	methods: {
		$tr: translate,
		$trLines: translateLines,
		$trList: translateList,
		$trLog(text) {
			return translateLog(text, [Game.state?.player?.name, ...(Game.state?.userSpells?.items ?? []).map(it => it.name)]);
		},
		$trName(item, original = item?.name) {
			if (item?.school === "crafted" || (item && toRaw(item) === toRaw(Game.state?.player))) return original;
			return translateItemName(item?.name ?? item?.id ?? original, original, item?.instanced);
		},
		listen: Events.listen,
		dispatch: Events.dispatch,
		removeListener: Events.removeListener,
		itemOver: ItemOver,
		emit: Events.emit,
		add: Events.add,
		elmId(name) {
			return name + this.$.uid;
		},
	},
};
