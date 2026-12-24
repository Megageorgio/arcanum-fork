<script>
import { defineAsyncComponent, reactive, isReactive, isReadonly } from "vue";
import Profile from "modules/profile";
import Game from "@/game";
import Menu from "@/ui/components/menu.vue";
import ResourcesView from "@/ui/panes/resources.vue";
import Tasks from "@/ui/sections/tasks.vue";
import Quickbar from "@/ui/quickbar.vue";
import ItemsBase from "@/ui/itemsBase";
import Vitals from "@/ui/panes/vitals.vue";
import DotView from "@/ui/items/dotView.vue";
import TopBar from "@/ui/top-bar.vue";

import Warn from "ui/popups/warn.vue";
import ItemPopup, { RollOver, ItemOut } from "./popups/itemPopup.vue";
import SettingsUI from "@/ui/popups/settings.vue";
import { Inspect, TEXT_FIELDS, listenInspect, startInspect, stopInspect } from "@/ui/inspect/inspect.js";
import { timeLeftText } from "@/ui/inspect/fastForward.js";

import LogView from "@/ui/outlog.vue";
import { panels } from "@/ui/panels/panels.js";

import Settings from "modules/settings";
import Cheats from "@/debug/cheats";
import DevConsole from "@/debug/devconsole.vue";

import { TRY_BUY, USE, TRY_USE, EVT_STAT } from "@/events";
import { TICK_TIME } from "@/game";
import { ENCOUNTER, TASK, WIZARD_CLASS } from "@/values/consts";
import { precise } from "@/util/format.js";

/**
 * @const {number} SAVE_TIME  - time in seconds between auto-saves.
 */
const SAVE_TIME = 30;

const SAVE_MSG =
	"As you currently own the Wizard hall, exporting the character file will not allow you to bring any hall progression over. Are you sure you want to export only the character data?";

/**
 * @listens [sell]
 */
export default {
	//mixins:__DIST ? [ItemsBase] : [ItemsBase,Cheats],\
	mixins: [ItemsBase, Cheats],
	components: {
		devconsole: DevConsole,
		resources: ResourcesView,
		tasks: Tasks,
		itempopup: ItemPopup,
		vitals: Vitals,
		log: LogView,
		quickbar: Quickbar,
		dots: DotView,
		warn: Warn,
		topbar: TopBar,
		settings: SettingsUI,
		login: defineAsyncComponent(() => import("./popups/login.vue")),
		register: defineAsyncComponent(() => import("./components/register.vue")),
		activities: defineAsyncComponent(() => import("./popups/activities.vue")),
		choice: defineAsyncComponent(() => import("./popups/choice.vue")),
		skills: defineAsyncComponent(() => import("./sections/skills.vue")),
		equipment: defineAsyncComponent(() => import("./equipment/equipment.vue")),
		inventory: defineAsyncComponent(() => import("./sections/inventory.vue")),
		potions: defineAsyncComponent(() => import("./sections/potions.vue")),
		home: defineAsyncComponent(() => import("./sections/home.vue")),
		player: defineAsyncComponent(() => import("./sections/player.vue")),
		bestiary: defineAsyncComponent(() => import("./sections/bestiary.vue")),
		travelogue: defineAsyncComponent(() => import("./sections/travelogue.vue")),
		spells: defineAsyncComponent(() => import("./sections/spells.vue")),
		adventure: defineAsyncComponent(() => import("./sections/adventure.vue")),
		minions: defineAsyncComponent(() => import("./sections/minions.vue")),
		scraft: defineAsyncComponent(() => import("./sections/scraft.vue")),
		glossary: defineAsyncComponent(() => import("./sections/glossary.vue")),
		domain: defineAsyncComponent(() => import("./siege/domain.vue")),
		"vue-menu": Menu,
	},
	data() {
		return {
			displayError: null,

			timed: false,
			debugTimer: [],
			state: null,
			psection: null,
			togRegister: false,
			showLogin: false,
			togSettings: false,
			// toggle activity manager
			togActivities: false,
			// copy of the setting: settings themselves are not reactive.
			speedupFactor: Settings.get("speedupFactor"),
			inspect: Inspect,
			panels,
		};
	},

	beforeCreate() {
		/**
		 * @property {number} loopId - interval id for game loop.
		 */
		this.loopId = 0;
		/**
		 * @property {number} repeaterId - interval id for auto-repeating click.
		 */
		this.repeaterId = 0;

		/**
		 * @property {(evt)=>null} repeatEndFunc - mouseup func to end repeater.
		 */
		this.repeatEndFunc = null;

		/**
		 * @property {NodeJS.Timeout} mainLoopTimeout - reference to ongoing main loop
		 */
		this.mainLoopTimeout = null;
	},

	created() {
		this.Profile = Profile;

		this.listen("load-error", this.onLoadError);
		this.listen("game-loaded", this.gameLoaded);
		this.listen("setting", this.onSetting);

		this.listen("pause", this.pause);
		this.listen("unpause", this.unpause);

		this.listen("show-register", this.onShowRegister, this);
		this.listen("show-login", this.onShowLogin, this);
	},
	mounted() {
		this.endInspect = listenInspect(() => this.$refs.inspect);
	},
	beforeUnmount() {
		this.endInspect();
		ItemOut();
		this.endRepeater();

		this.removeListener("load-error", this.onLoadError);
		this.removeListener("game-loaded", this.gameLoaded);
		this.removeListener("setting", this.onSetting);
		this.removeListener("pause", this.pause);
		this.removeListener("unpause", this.unpause);

		this.removeListener("show-register", this.onShowRegister);
		this.removeListener("show-login", this.onShowLogin);
	},
	methods: {
		onLoadError(err) {
			this.displayError = err;
		},

		gameLoaded() {
			this.state = Game.state;
			this.speedupFactor = Settings.get("speedupFactor");

			let curview = Settings.get("curview") || "sect_main";
			this.section = this.state.sections.find(v => v.id === curview);

			this.initEvents();
		},

		/**
		 * Listen non-system events.
		 */
		initEvents() {
			this.add("save-file-check", this.trySave);
			this.add("sell", this.onSell);
			this.add("take", this.onTake);

			this.add("upgrade", this.onItem);
			this.add(TASK, this.onItem);
			this.add("spell", this.onItem);

			this.add("equip", this.onEquip);
			this.add("unequip", this.onUnequip);
			this.add("enchant", this.onEnchant);
			this.add("craft", this.onCraft);
			// display warn dialog.
			this.add("warn", this.onWarn);

			this.add("showActivities", () => {
				this.togActivities = true;
			});

			this.add("repeater", this.makeRepeater, this);
			this.add("endrepeater", this.endRepeater, this);

			this.add(TRY_USE, this.tryUse);
			this.add(USE, this.onUse);

			this.add("quickslot", this.doQuickslot);

			this.add(TRY_BUY, this.onBuy);

			// dispatch start stats.
			this.dispatch(EVT_STAT, "titles", this.state.player.titles.length);
			this.dispatch(EVT_STAT, "level", this.state.getData("level").valueOf());
			this.dispatch(EVT_STAT, "prestige", this.state.getData("prestige").valueOf());
		},

		onSetting(setting, val) {
			if (setting === "autosave") {
				if (val) this.startAutoSave();
				else this.stopAutoSave();
			} else if (setting === "speedupFactor") this.speedupFactor = val;
		},

		onShowLogin() {
			this.showLogin = true;
		},
		onShowRegister() {
			this.togRegister = true;
		},

		stopAutoSave() {
			if (this.saver) {
				let int = this.saver;
				this.saver = null;
				clearInterval(int);
			}
		},

		startAutoSave() {
			if (!this.isMainLoopActive()) return;
			if (Settings.getSubVars("saves").autosave === false) return;

			if (!this.saver) {
				this.saver = setInterval(() => this.dispatch("autosave"), 1000 * SAVE_TIME);
			}
		},

		pause() {
			if (this.isMainLoopActive()) {
				clearTimeout(this.mainLoopTimeout);
				this.mainLoopTimeout = null;
			}
			this.stopAutoSave();
			this.endRepeater();

			if (this.keyListen) window.removeEventListener("keydown", this.keyListen, false);
		},

		/**
		 * Item repeats until released.
		 * @param {GData} it - item being used.
		 */
		makeRepeater(it) {
			if (this.repeaterId) {
				clearInterval(this.repeaterId);
				this.repeaterId = 0;
			}
			this.repeaterId = setInterval(t => Game.tryItem(t), 50, it);
		},

		/**
		 * Cancel active repeater.
		 */
		endRepeater() {
			if (this.repeaterId) {
				clearInterval(this.repeaterId);
				this.repeaterId = 0;
			}
			if (this.repeatEndFunc) {
				document.removeEventListener("mouseup", this.repeatEndFunc);
				this.repeatEndFunc = null;
			}
		},

		unpause() {
			if (!Game.loaded) return;

			if (!this.isMainLoopActive()) this.mainLoop();

			this.keyListen = evt => {
				if (evt.repeat) return;
				this.keyDown(evt);
				evt.stopPropagation();
			};

			window.addEventListener("keydown", this.keyListen, false);
			this.startAutoSave();
		},

		isMainLoopActive() {
			return this.mainLoopTimeout;
		},

		mainLoop() {
			this.mainLoopLogic();

			this.mainLoopTimeout = setTimeout(() => this.mainLoop(), TICK_TIME);
		},

		mainLoopLogic() {
			let time = 0;

			if (this.timed) {
				time = performance.now();
				if (this.timed <= 1) this.timed = Date.now();
			}

			Game.update();

			if (this.timed) {
				const ind = this.debugTimer.push(performance.now() - time) - 1;
				let sumTime = this.debugTimer.reduce((a, b) => a + b);
				console.log(
					`frame(${this.debugTimer.length}): ${precise(this.debugTimer[ind])}ms	` +
						`avg: ${precise(sumTime / this.debugTimer.length)}ms	` +
						`max: ${precise(Math.max(...this.debugTimer))}ms	` +
						`min: ${precise(Math.min(...this.debugTimer))}ms	`,
				);
				if (Date.now() - this.timed >= 30000) {
					this.finishDebugTiming();
				}
			}
		},
		finishDebugTiming() {
			console.log(
				`Done timing! Timed: ${Date.now() - this.timed}ms	Sum of frames: ${precise(this.debugTimer.reduce((a, b) => a + b))}ms`,
			);
			this.timed = false;
			this.debugTimer.length = 0;
		},
		toggleInspect() {
			if (this.inspect.active) stopInspect();
			else startInspect(this.$refs.inspect);
		},
		closeCard: stopInspect,
		handleTurboModeChange() {
			Game.isInTurboMode.value = !Game.isInTurboMode.value;
		},
		keyDown(e) {
			if (!this.isMainLoopActive()) return;
			// typing in a text field must not trigger shortcuts.
			if (e.target instanceof Element && e.target.closest(TEXT_FIELDS)) return;

			if (e.key === "t") {
				if (!this.timed) this.timed = true;
				else this.finishDebugTiming();
			}
			let slice = e.code.slice(0, -1);
			if (slice === "Digit" || slice === "Numpad") {
				let num = Number(e.code.slice(-1));

				if (e.altKey) {
					if (Inspect.active) return;
					let oldid = Game.state.currentSpellLoadout;

					let newloadout = Game.state.spellLoadouts.items[num - 1];

					if (newloadout !== undefined) {
						Game.state.spellLoadouts.changeLoadout(Game.state, newloadout.id);
					}
				} else if (
					e.shiftKey &&
					RollOver.item &&
					!Array.isArray(RollOver.item) &&
					RollOver.item.type !== ENCOUNTER &&
					RollOver.item.type !== WIZARD_CLASS
				) {
					this.state.setQuickSlot(RollOver.item, num);
				} else {
					let it = this.state.getQuickSlot(num);
					if (it) this.doQuickslot(it);
				}
			}
		},

		/**
		 * Use a quickslot the same way as the button of its item, warning included.
		 * Nothing is used while inspecting or before the player has answered an open question.
		 * @param {QuickSlot} slot
		 */
		doQuickslot(slot) {
			if (Inspect.active || this.$refs.warn.item) return;
			const it = slot?.slotTarget(Game);
			if (!it || !Game.canUse(it)) return;
			this.onItem(it);
		},

		onEquip(it, inv) {
			Game.equip(it, inv);
		},

		onUnequip(slot, it) {
			Game.unequip(slot, it);
		},

		onTake(item, source) {
			Game.take(item, source);
		},

		onCraft(it) {
			Game.craft(it);
		},

		/**
		 * Use instanced item.
		 */
		onUse(it, inv) {
			Game.use(it, inv);
		},

		/**
		 * @param {Enchant} e - enchantment
		 * @param {Item} targ - enchant target.
		 */
		onEnchant(e, targ) {
			Game.tryUseOn(e, targ);
		},

		onSell(it, inv, count) {
			Game.trySell(it, inv, count);
		},

		itemOut: ItemOut,

		/**
		 * Item clicked.
		 */
		trySave(e) {
			if (this.hasHall) {
				this.$refs.warn.show(SAVE_MSG, null, true, e);
			} else this.dispatch("save-file", e);
		},
		onItem(item) {
			if (!item) return;
			if (item.warn) {
				//&& !Settings.getSubVar('nowarn', item.id)) {

				this.$refs.warn.show(item);
			} else Game.tryItem(item);
		},

		onConfirmed(it, nowarn, e = null) {
			if (typeof it !== "string") {
				it.warn = !nowarn;
				Game.tryItem(it);
			}
			if (typeof it == "string" && it === SAVE_MSG) {
				this.dispatch("save-file", e);
			}
		},

		/**
		 * Warning should trigger.
		 * @param {string} msg - warning message
		 * @param {()=>{}} res - success callback.
		 */
		onWarn(msg, res) {
			this.$refs.warn.show(msg, res);
		},

		tryUse(it) {
			Game.tryItem(it);
		},

		/**
		 * Buy a spell or item without casting/using the item or its mods.
		 * @property {Item} item - item to buy.
		 */
		onBuy(item) {
			Game.tryBuy(item);
		},
	},

	computed: {
		hasHall() {
			return Profile.hasHall();
		},
		section: {
			get() {
				return this.psection;
			},
			set(v) {
				this.psection = v;
				if (v) Settings.set("curview", v.id);
			},
		},

		menuItems() {
			return this.state.sections.filter(it => !this.locked(it) && !it.parent);
		},

		hall() {
			return Profile.hall;
		},

		mergedresources() {
			return this.state.resources.concat(this.hall.resources);
		},

		/** How long the stored time lasts at the chosen speed. */
		turboLeft() {
			return timeLeftText(this.state.getData("offlinetime").valueOf(), this.speedupFactor, this.$tr);
		},
		inspectTip() {
			return "Inspect: presses show descriptions and use nothing until the card is closed. On a keyboard, I pins the description under the pointer and Esc closes it.";
		},
		turboButton() {
			return {
				backgroundColor: Game.isInTurboMode.value ? "green" : "",
			};
		},
		/** Hidden panels give their room to the section. */
		panelClass() {
			const { resources, vitals, log } = this.panels;
			return {
				"no-vitals": !vitals,
				fewer: !resources || !vitals || !log,
				bare: !resources && !vitals && !log,
			};
		},
		playerDots() {
			return this.state.player.dots.filter(dot => !dot.siege);
		},
	},
};
</script>

<template>
	<div class="full" :class="{ inspecting: inspect.active }" @mouseover.capture.stop="itemOut($event)">
		<devconsole />
		<topbar @open-settings="togSettings = true">
			<template #center>
				<button
					type="button"
					ref="inspect"
					class="inspect-btn"
					v-if="state"
					data-inspect-pass
					:class="{ on: inspect.active }"
					:aria-pressed="inspect.active"
					:aria-label="$tr('Inspect')"
					@mouseenter.capture.stop="itemOver($event, inspectTip)"
					@click="toggleInspect">
					?
				</button>
				<button
					type="button"
					class="turbo-btn"
					v-if="state"
					@mouseenter.capture.stop="itemOver($event, 'Use stored time to speed up the game')"
					@click="handleTurboModeChange"
					:style="turboButton">
					{{ $tr("Fast-forward") }}<small v-if="turboLeft">{{ turboLeft }}</small>
				</button>
				<span class="load-message" v-if="!state">{{ $tr("LOADING DATA...") }}</span>
				<span class="load-error" v-if="displayError">{{ $tr("ERROR") }} {{ displayError }}</span>
				<dots v-if="state" :dots="playerDots" />
			</template>
		</topbar>

		<!-- popups -->
		<itempopup @close="closeCard" />
		<warn ref="warn" @confirmed="onConfirmed" />
		<choice />
		<register v-if="Profile.CLOUD && togRegister" @close="togRegister = false" />
		<login v-if="Profile.CLOUD && showLogin" @close="showLogin = false" />
		<settings v-if="togSettings" @close-settings="togSettings = false" />
		<activities v-if="togActivities" @close="togActivities = false" />
		<!-- end popups -->

		<span class="load-message" v-if="displayError">
			{{ $tr("Please try refreshing the page few times. If problem persists, you can seek help through Discord.") }}
		</span>
		<div v-if="state" class="game-main" :class="panelClass">
			<resources :items="mergedresources" />
			<vue-menu class="game-mid" :items="menuItems" v-model="section">
				<template #sect_main>
					<tasks class="main-tasks" />
				</template>

				<template #sect_skills>
					<skills :state="state" />
				</template>

				<template #sect_player>
					<player />
				</template>

				<template #sect_home>
					<home :state="state" />
				</template>

				<template #sect_raid>
					<adventure :state="state" />
				</template>

				<template #sect_equip>
					<equipment />
				</template>

				<template #sect_spells>
					<spells />
				</template>

				<template #sect_scraft>
					<scraft />
				</template>

				<template #sect_potions>
					<potions />
					<inventory :inv="state.inventory" types="potion" />
				</template>

				<template #sect_domain>
					<domain :state="state" />
				</template>

				<template #sect_bestiary>
					<bestiary />
				</template>

				<template #sect_travelogue>
					<travelogue />
				</template>

				<template #sect_minions>
					<minions />
				</template>

				<template #sect_glossary>
					<glossary />
				</template>
			</vue-menu>

			<vitals :state="state" />
			<log />
		</div>

		<quickbar v-if="state" class="bot-bar" :bars="state.bars" />
	</div>
</template>

<style>
/* Russian labels already have their intended case. */
html[lang="ru"] #vueRoot * {
	text-transform: none;
}

/* Names stored in lower case. In English every word of these labels is capitalized, in Russian only the first. */
html[lang="ru"]
	#vueRoot
	:is(
		.item-name,
		.lg-name,
		.task-btn,
		.groupTitle > span,
		.skill span,
		.schooltitle > span,
		.home-furniture td.name,
		.home-furniture th,
		.minions .rez,
		.quickslot .container > div,
		.res-strip .cell-name,
		.res-strip .row-name,
		.res-strip .group-name
	)::first-letter {
	text-transform: uppercase;
}

/* A flex box has no first letter to style: keep the name centred without it. */
html[lang="ru"] #vueRoot .inventory .item-name {
	display: block;
	align-content: center;
}

/* Disabled controls get no presses. While inspecting, the element around them takes the press instead. */
.full.inspecting :disabled,
.full.inspecting :disabled * {
	pointer-events: none;
}

.full.inspecting,
.full.inspecting * {
	cursor: help;
}

/* some touch browsers only send clicks to elements which look clickable */
@media (hover: none) {
	.full.inspecting,
	.full.inspecting * {
		cursor: pointer;
	}
}
</style>

<style scoped>
div.full {
	display: flex;
	background: inherit;
	flex-direction: column;
	min-width: 50vw;
	max-height: 100vh;
	height: 100vh;
}

.inspect-btn {
	flex: 0 0 auto;
	min-width: 2.5em;
	font-weight: bold;
}

.inspect-btn.on {
	border: 2px solid currentColor;
}

.turbo-btn {
	flex: 0 0 auto;
}

.turbo-btn small {
	display: block;
	text-transform: none;
	white-space: nowrap;
	font-variant-numeric: tabular-nums;
}

@media (max-width: 800px), (hover: none) {
	.inspect-btn,
	.turbo-btn {
		min-width: 44px;
		min-height: 44px;
	}
}

div.game-mid div.main-tasks {
	overflow-y: auto;
	height: 100%;
}

div.upgrade-list {
	min-height: 0;
	/*border-top: 1px solid var( --separator-color );*/
	margin-top: var(--sm-gap);
}

div.bot-bar {
	background: inherit;
	border-top: 1px solid var(--separator-color);
	padding: var(--md-gap);
}

/* the height of the hidden bar goes to the game */
.full:has(> .bot-bar.collapsed) .game-main {
	max-height: none;
}

/* without vitals the running tasks are a low row under the section, between the other two columns */
@media not all and (max-width: 800px) {
	div.full div.game-main.no-vitals {
		display: grid;
		grid-template: minmax(0, 1fr) auto / auto minmax(0, 1fr) auto;
	}

	.no-vitals > :deep(.res-list) {
		grid-area: 1 / 1 / 3 / 2;
	}

	.no-vitals > .game-mid {
		grid-area: 1 / 2 / 2 / 3;
	}

	.no-vitals > .vitals {
		grid-area: 2 / 2 / 3 / 3;
		border-top: 1px solid var(--separator-color);
		border-left: 1px solid var(--separator-color);
		border-right: 1px solid var(--separator-color);
	}

	.no-vitals > .log-view {
		grid-area: 1 / 3 / 3 / 4;
		width: clamp(8em, 20vw, 14em);
	}
}

/* stacked panels: the section takes the height which is left */
@media (max-width: 800px) {
	div.full div.game-main.fewer > div.game-mid {
		flex-grow: 1;
	}

	div.full div.game-main.bare > div.game-mid {
		flex: 1 1 0;
		height: auto;
		min-height: 60%;
	}
}

span.load-message {
	padding: var(--md-gap) var(--md-gap) var(--md-gap);
}

span.load-error {
	padding: var(--md-gap) var(--md-gap) var(--md-gap);
	color: red;
}
</style>
