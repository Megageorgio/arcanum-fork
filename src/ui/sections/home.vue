<script>
import Game from "@/game";
import Settings from "modules/settings";
import Menu from "@/ui/components/menu.vue";

import Profile from "modules/profile";

import ItemsBase from "@/ui/itemsBase";

import Furniture from "@/ui/sections/furniture.vue";
import SlotPick from "@/ui/components/slotpick.vue";
import { HOME } from "@/values/consts";
import { defineAsyncComponent } from "vue";

const EXCLUDED_FURNITURE_TAGS = ["t_infrastructure"];

/**
 * @emits sell
 */
export default {
	props: ["state"],
	mixins: [ItemsBase],
	components: {
		slotpick: SlotPick,
		hall: defineAsyncComponent(() => import(/* webpackChunkName: "hall-ui" */ "../hall/hall.vue")),
		furniture: Furniture,
		converters: defineAsyncComponent(() => import(/* webpackChunkName: "converters-ui" */ "./converters.vue")),
		"vue-menu": Menu,
	},
	data() {
		let opts = Settings.getSubVars(HOME);

		return {
			hallOpen: false,
			hsection: null,
			furnitureFilter: furn => {
				for (let tag of EXCLUDED_FURNITURE_TAGS) if (furn.hasTag(tag)) return false;
				return true;
			},
		};
	},
	methods: {
		openHall() {
			this.hallOpen = true;
		},

		closeHall() {
			this.hallOpen = false;
		},

		gameLoaded() {},
	},
	computed: {
		hallUnlocked() {
			return Game.state.getData("evt_hall") > 0;
		},
		hallName() {
			return Profile.hall.name;
		},

		menuItems() {
			return this.state.sections.filter(it => !this.locked(it) && it.parent === "home");
		},
		section: {
			get() {
				return this.hsection || "sect_furniture";
			},
			set(v) {
				this.hsection = v;
				if (v) Settings.set("homeview", v.id);
			},
		},
	},
	created() {
		let homeview = Settings.get("homeview") || "sect_furniture";
		this.section = Game.state.sections.find(v => v.id === homeview);
	},
};
</script>

<template>
	<div class="home-view">
		<hall v-if="hallOpen" @close="closeHall" />
		<div class="pick-slots">
			<button type="button" class="task-btn" v-if="hallUnlocked" @click="openHall">{{ hallName }}</button>

			<slotpick :title='$tr("Home")' pick="home" must-pay="true" nonetext="Move in" />
			<slotpick title="Werry" hide-empty="true" pick="werry" />
		</div>

		<div class="content">
			<vue-menu class="home-mid" :items="menuItems" v-model="section">
				<template #sect_furniture>
					<furniture class="home-furniture" :furnitureFilter="this.furnitureFilter" :spaceId="'space'" />
				</template>
				<template #sect_converters>
					<converters />
				</template>
			</vue-menu>
		</div>
	</div>
</template>

<style scoped>
div.home-view {
	container-type: inline-size;
	display: flex;
	height: 100%;
	width: 100%;
	/* the furniture goes below the home when there is no room beside it */
	flex-flow: row wrap;
	align-content: flex-start;
	overflow-y: auto;
	padding-left: 1rem;
	padding-right: 1rem;
}

div.home-mid,
div.home-mid div.menu-items {
	width: 100%;
}

/* the tabs above the list must not push its last rows out of the panel */
div.home-mid {
	display: flex;
	flex-direction: column;
	min-height: 0;
	min-width: 0;
}

div.home-mid div.home-furniture {
	display: flex;
	overflow-y: auto;
	height: 93%;
	flex-basis: 100%;
}

div.home-view .content {
	display: flex;
	overflow-y: hidden;
	height: 100%;
	flex: 1 1 20rem;
	min-width: 0;
	padding-top: var(--tiny-gap);
}

div.pick-slots {
	display: flex;
	flex-flow: column nowrap;

	margin-top: 0.9em;
	margin-right: 1rem;
	flex-basis: 5rem;
}

@media (max-width: 800px) {
	div.home-view {
		flex-flow: column nowrap;
		padding: 0 var(--sm-gap);
	}

	div.home-view .content {
		flex: 1;
		min-height: 0;
	}

	div.pick-slots {
		flex: 0 0 auto;
		flex-flow: row wrap;
		margin: 0;
	}
}

/* one above the other: the whole section scrolls, without a second scrollbar inside */
@container (max-width: 28rem) {
	div.home-view .content {
		flex: none;
		width: 100%;
		height: auto;
		overflow: visible;
	}

	div.home-mid div.home-furniture {
		height: auto;
		overflow: visible;
	}

	div.home-view div.content div.home-mid :deep(.menu-content) {
		overflow: visible;
	}
}
</style>
