<script>
import { hintsEnabled, setHintsEnabled } from "@/visuals/resourceHints.js";
import { TEXT_SCALES, setTextScale, textScale } from "@/ui/discoveries/textScale.js";
import Recap from "@/ui/discoveries/recap.vue";
import PanelSettings from "@/ui/panels/panelSettings.vue";
import Settings from "modules/settings";
import { centerX } from "@/ui/popups/popups";
import tasks from "ui/sections/tasks.vue";
import resources from "ui/panes/resources.vue";
import Menu from "@/ui/components/menu.vue";
import Game from "@/game.js";
import ItemsBase from "ui/itemsBase.js";

/**
 * @emits save-settings
 * @emits setting
 */
export default {
	mixins: [ItemsBase],
	components: {
		"vue-menu": Menu,
		resources,
		tasks,
		recap: Recap,
		"panel-settings": PanelSettings,
	},
	emits: ["close-settings"],

	data() {
		let vars = Settings.vars;
		let curview = Settings.get("curview") || "sect_settings_main";

		return {
			psection: null,
			showRecap: false,
			sCompactMode: vars.compactMode,
			sDarkMode: vars.darkMode,
			sSmoothBars: vars.smoothBars,
			sDebugRate: vars.debugRate,
			sTotalRate: vars.totalRate,
			sEnsureMaxProduction: vars.ensureMaxProduction,
			sSpeedupFactor: vars.speedupFactor,
			sHighlightResources: vars.highlightResources,
			saves: Object.assign({}, Settings.getSubVars("saves")),
		};
	},

	updated() {
		centerX(this.$el);
	},

	created() {
		this.TEXT_SCALES = TEXT_SCALES;
		this.psection = Game.state.sections.find(v => v.id === "sect_settings_main");
		for (let p in Settings.vars) {
			this.dispatch("setting", p, Settings.vars[p]);
		}
	},

	methods: {
		clear() {},

		close() {
			this.dispatch("save-settings");
			this.$emit("close-settings");
		},
	},

	computed: {
		resourceHints: { get: () => hintsEnabled.value, set: setHintsEnabled },
		textScale: { get: () => textScale.value, set: setTextScale },
		menuItems() {
			return Game.state.sections.filter(it => it.parent === "settings");
		},
		compactMode: {
			get() {
				return this.sCompactMode;
			},
			set(v) {
				Settings.set("compactMode", v);
				this.sCompactMode = v;
				this.dispatch("setting", "compactMode", v);
			},
		},
		autosave: {
			get() {
				return this.saves.autosave;
			},
			set(v) {
				this.saves.autosave = Settings.setSubVar("saves", "autosave", v);
				this.dispatch("setting", "autosave", v);
			},
		},
		darkMode: {
			get() {
				return this.sDarkMode;
			},
			set(v) {
				Settings.set("darkMode", v);
				this.sDarkMode = v;
				this.dispatch("setting", "darkMode", v);
			},
		},
		smoothBars: {
			get() {
				return this.sSmoothBars;
			},
			set(v) {
				Settings.set("smoothBars", v);
				this.sSmoothBars = v;
				this.dispatch("setting", "smoothBars", v);
			},
		},
		debugRate: {
			get() {
				return this.sDebugRate;
			},
			set(v) {
				Settings.set("debugRate", v);
				this.sDebugRate = v;
				this.dispatch("setting", "debugRate", v);
			},
		},
		totalRate: {
			get() {
				return this.sTotalRate;
			},
			set(v) {
				Settings.set("totalRate", v);
				this.sTotalRate = v;
				this.dispatch("setting", "totalRate", v);
			},
		},
		ensureMaxProduction: {
			get() {
				return this.sEnsureMaxProduction;
			},
			set(v) {
				Settings.set("ensureMaxProduction", v);
				this.sEnsureMaxProduction = v;
				this.dispatch("setting", "ensureMaxProduction", v);
			},
		},
		speedupFactor: {
			get() {
				return this.sSpeedupFactor;
			},
			set(v) {
				Settings.set("speedupFactor", v);
				this.sSpeedupFactor = v;
				this.dispatch("setting", "speedupFactor", v);
			},
		},
		highlightResources: {
			get() {
				return this.sHighlightResources;
			},
			set(v) {
				Settings.set("highlightResources", v);
				this.sHighlightResources = v;
				this.dispatch("setting", "highlightResources", v);
			},
		},
		autoSaveTip() {
			return "Periodically save current game.";
		},
	},
};
</script>

<template>
	<div :class="['settings', 'popup']">
		<vue-menu class="game-mid" :items="menuItems" v-model="psection">
			<template #sect_settings_main>
				<div>
					<label :for="elmId('dark-mode')">{{ $tr("Dark Mode") }}</label>
					<input type="checkbox" :id="elmId('dark-mode')" v-model="darkMode" />
				</div>
				<div>
					<label :for="elmId('resource-hints')">{{ $tr("Resource icons and colors") }}</label>
					<input type="checkbox" :id="elmId('resource-hints')" v-model="resourceHints" />
				</div>
				<div>
					<label :for="elmId('text-size')">{{ $tr("Text size") }}</label>
					<select :id="elmId('text-size')" class="text-size" v-model.number="textScale">
						<option v-for="size in TEXT_SCALES" :key="size" :value="size">{{ size }}%</option>
					</select>
				</div>
				<div>
					<label :for="elmId('compact-mode')">{{ $tr("Compact Mode") }}</label>
					<input type="checkbox" :id="elmId('compact-mode')" v-model="compactMode" />
				</div>
				<div>
					<label :for="elmId('smooth-bars')">{{ $tr("Smooth bars") }}</label>
					<input type="checkbox" :id="elmId('smooth-bars')" v-model="smoothBars" />
				</div>
				<div>
					<label :for="elmId('highlight-resources')">{{ $tr("Resource highlights") }}</label>
					<input type="checkbox" :id="elmId('highlight-resources')" v-model="highlightResources" />
					<div class="calc-text">
						{{ $tr("Highlight consumed and produces resources when hovering over consumers/producers.") }}
					</div>
				</div>
				<div>
					<label :for="elmId('auto-save')">{{ $tr("Auto-Save") }}</label>
					<input type="checkbox" :id="elmId('auto-save')" v-model="autosave" />
					<div class="calc-text">
						{{ $tr("Periodically save game to storage. Game is saved to Browser storage by default.") }}
					</div>
				</div>
				<panel-settings />
				<!-- the log has the same button, but on narrow screens it is far away -->
				<div>
					<button type="button" @click="showRecap = true">{{ $tr("Where I left off") }}</button>
					<recap v-if="showRecap" @close="showRecap = false" @go="close" />
				</div>
			</template>
			<template #sect_settings_extra>
				<h3>{{ $tr("Tooltip Stats") }}</h3>
				<div>
					<label :for="elmId('debug-rate')">{{ $tr("Expand Resource Rate") }}</label>
					<input type="checkbox" :id="elmId('debug-rate')" v-model="debugRate" />
					<div class="calc-text">
						{{ $tr("List all known sources of a resource's change per second, without shortening the list.") }}
					</div>
				</div>
				<div>
					<label :for="elmId('total-rate')">{{ $tr("Display total task effects") }}</label>
					<input type="checkbox" :id="elmId('total-rate')" v-model="totalRate" />
					<div class="calc-text">
						{{ $tr("Shows remaining costs to pay and resources to acquire until next completion (for tasks with completion time of more than 1 second)") }}
					</div>
				</div>
				<h3>{{ $tr("Gameplay adjustments") }}</h3>
				<div>
					<label :for="elmId('ensure-max')">{{ $tr("Maximized efficiency mode") }}</label>
					<input type="checkbox" :id="elmId('ensure-max')" v-model="ensureMaxProduction" />
					<div class="calc-text">
						{{ $tr("Actions will only be performed if their outputs can be fully collected") }}<br />
						{{ $tr("Warning! This can prevent you from fully filling your resources to max, but will prevent wastefully underpoducing.") }}
					</div>
				</div>
				<div>
					<label :for="elmId('speedup-factor')">{{ $tr("Fastforward speed") }}</label>
					<input
						type="number"
						min="1"
						max="1000"
						required
						:id="elmId('speedup-factor')"
						v-model="speedupFactor" />
					<div class="calc-text">
						{{ $tr("Speedup factor for fast-forward feature. It is not recommended to set it above 25, depending on your PC performance.") }}
					</div>
				</div>
			</template>
		</vue-menu>
		<hr />

		<div class="buttons">
			<span>
				<confirm @confirm="dispatch('reset')">{{ $tr("Wipe Wizard") }}</confirm>
				<confirm @confirm="dispatch('resetHall')">{{ $tr("Wipe Hall Save") }}</confirm>
			</span>

			<button type="button" class="close" @click="close">{{ $tr("Close") }}</button>
		</div>
	</div>
</template>

<style scoped>
.settings {
	height: auto;
	min-height: 17rem;
	min-width: 30%;
	max-width: 60%;
	max-height: calc(100vh - 4rem);
	display: flex;
	flex-direction: column;
	position: absolute;
	z-index: 10000;
	top: 3rem;
	background: var(--background-color);
	border: var(--popup-border);
	border-radius: 0.2rem;
	padding: var(--md-gap);
}

hr {
	width: 100%;
	flex-shrink: 0;
}

.text-size {
	margin-left: var(--sm-gap);
}

.menu-content > h3 {
	margin: 0.1em;
}

.menu-content > div {
	padding: 0.1rem 0.3rem 0 0.3rem;
}

div.full div.game-mid {
	border-left: 0;
	border-right: 0;
	/* only the options scroll, the buttons below stay reachable */
	flex: 0 1 auto;
	height: auto;
	min-height: 0;
}

.buttons {
	display: flex;
	flex-flow: row wrap;
	flex-shrink: 0;
	justify-content: space-between;
	margin-top: auto;
}

.buttons .close {
	margin-left: auto;
}

@media (max-width: 800px) {
	.settings {
		max-width: calc(100vw - 1rem);
	}
}
</style>
