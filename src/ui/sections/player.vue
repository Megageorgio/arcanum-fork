<script>
import Game from "@/game";
import SlotPick from "@/ui/components/slotpick.vue";
import AllUpgrades from "@/ui/panes/allupgrades.vue";
import { floor, lowFixed, precise } from "@/util/format";
import { ResistCategories } from "@/values/combatVars";
import { getDelay } from "@/values/consts";
import Profile from "modules/profile";
import { defineAsyncComponent } from "vue";

export default {
	components: {
		upgrades: AllUpgrades,
		slotpick: SlotPick,
		hall: defineAsyncComponent(() => import(/* webpackChunkName: "hall-ui" */ "../hall/hall.vue")),
	},
	data() {
		return { hallOpen: false };
	},
	beforeCreate() {
		this.player = Game.state.player;
	},
	computed: {
		wizName: {
			get() {
				return this.player.name;
			},
			set(v) {
				if (v) this.player.setName(v);
			},
		},
		hallUnlocked() {
			return Profile.hasHall();
		},
		hallName() {
			return Profile.hall.name;
		},
		title() {
			return this.player.title;
		},
		speed() {
			return this.player.speed.value;
		},
		delay() {
			return "".concat("Turn delay: ", getDelay(this.player.speed.value).toPrecision(2), " seconds");
		},
		bonusNames() {
			return Object.keys(this.player.bonuses);
		},
		level() {
			return this.player.level.value;
		},
		defense() {
			return this.player.defense;
		},
		dodge() {
			return Math.floor(this.player.dodge.valueOf());
		},
		thorns() {
			return Math.floor(this.player.stat_thorns.valueOf());
		},
		reflect() {
			return Math.floor(this.player.stat_reflect.valueOf());
		},
		luck() {
			return Math.floor(this.player.luck.valueOf());
		},
		damage() {
			return this.player.damage.valueOf();
		},
		tohit() {
			return this.player.tohit.value;
		},
		exp() {
			return this.floor(this.player.exp.value);
		},
		next() {
			return this.floor(this.player.next);
		},
		mount() {
			return Game.state.getSlot("mount");
		},
		chainhit() {
			return (this.player.chainhit - 1).toPrecision(3);
		},
		chaincast() {
			return (this.player.chaincast - 1).toPrecision(3);
		},
		sp() {
			return this.player.sp;
		},
		spStr() {
			return lowFixed(this.player.sp);
		},
		resist() {
			return this.player.resist;
		},
		orderedResist() {
			const global = {
				all: 0,
				physical: 0,
				prismatic: 0,
			};
			const ordered = {};

			const categories = {};
			for (let p in ResistCategories) {
				const category = ResistCategories[p];
				global[category] = 0;
				categories[category] ??= {};
				categories[category][p] = 0;
				ordered[p] = 0;
			}

			const resist = this.resist;
			for (let p in resist) {
				if (global[p] !== undefined) global[p] = resist[p].value;
				else ordered[p] = resist[p].value;
			}

			if (global.all > 0) ordered.other = 0;
			for (let p in ordered) ordered[p] += global.all;

			for (let category in categories) {
				for (let p in categories[category]) {
					ordered[p] += global[category];
				}
			}

			return ordered;
		},
		potencies() {
			return Game.state.potencies.filter(p => precise(p.value) != 100);
		},
		orderedPotencies() {
			let global = {
				physdmg: true,
				spelldmg: true,
				spellheal: true,
				spellrestore: true,
			};
			let ordered = {
				slashdmg: true,
				piercedmg: true,
				bluntdmg: true,
				manadmg: true,
				waterdmg: true,
				airdmg: true,
				firedmg: true,
				earthdmg: true,
				naturedmg: true,
				spiritdmg: true,
				lightdmg: true,
				shadowdmg: true,
			};
			let potencies = this.potencies;
			for (let potency of potencies) {
				if (global[potency.id]) global[potency.id] = potency;
				else ordered[potency.id] = potency;
			}
			for (let p in global) if (global[p] === true) delete global[p];

			for (let p in ordered) if (ordered[p] === true) delete ordered[p];

			return [global, ordered];
		},
		globalPotencies() {
			return this.orderedPotencies[0];
		},
		schoolPotencies() {
			return this.orderedPotencies[1];
		},
		notorietyTip() {
			return this.hallUnlocked
				? "A measure of reputation. Each point of notoriety provides one point of hall prestige. Hall prestige may be spent to purchase Hall Upgrades."
				: "A measure of reputation. Found a Wizard's Hall to learn more.";
		},
		defenseTip() {
			return "Reduces damage taken.";
		},
		dodgeTip() {
			return "Determines your chance to dodge.";
		},
		thornsTip() {
			return "Retaliates with flat damage when struck by an enemy. Reduced by enemy defense.";
		},
		reflectTip() {
			return "Retaliates with percentage of damage taken when struck by an enemy. Reduced by enemy defense.";
		},
		hitTip() {
			return "Determines your accuracy. Every 100 hit bonus halves opponents effective dodge";
		},
		luckTip() {
			return "Increases your overall chance to gain loot.";
		},
		chainhitTip() {
			return "Each point means an additional attack is made each turn. Fractional amounts translate to a percentage chance (eg:- 0.2 equals 20%).";
		},
		chaincastTip() {
			return "Each point means an additional spell cast each turn. Fractional amounts translate to a percentage chance (eg:- 0.2 equals 20%).";
		},
	},
	methods: {
		floor: floor,
		precise: precise,
		openHall() {
			this.hallOpen = true;
		},
		closeHall() {
			this.hallOpen = false;
		},
		pickTitle($evt) {
			this.emit("choice", this.player.titles, {
				cb: p => {
					if (p) {
						this.player.setTitle(p);
					}
				},
				elm: $evt.target,
				strings: true,
				title: "Titles",
			});
		},
	},
};
</script>

<template>
	<div class="player-view">
		<hall v-if="hallOpen" @close="closeHall" />
		<div class="sheet">
			<div class="identity">
				<h3 class="text-entry">
					<input type="text" class="fld-name" v-model="wizName" />
					<span v-if="hallUnlocked">
						<button type="button" @click="openHall">{{ hallName }}</button>
					</span>
				</h3>
				<span @mouseenter.capture.stop="itemOver($event, player.titles, { title: 'Titles' })">
					<button
						v-if="player.titles.length > 0"
						type="button"
						class="titleConfig"
						@click="pickTitle($event)"></button>
					<strong>{{ $tr("Title:") }} {{ $tr(title) }}</strong>
				</span>
			</div>
			<div class="stat-block">
				<div class="slotpick"><strong>{{ $tr("Body shape") }}</strong><slotpick pick="bodyplan" label="Body shape" /></div>
				<div class="slotpick"><strong>{{ $tr("Leisure") }}</strong><slotpick pick="leisure" label="Leisure" canRemove="true" /></div>
				<div class="slotpick"><strong>{{ $tr("Mount") }}</strong><slotpick pick="mount" label="Mount" canRemove="true" /></div>
				<div class="slotpick"><strong>{{ $tr("Companion") }}</strong><slotpick pick="companion" label="Companion" canRemove="true" /></div>
			</div>
			<h4 class="section-header">{{ $tr("Personal") }}</h4>
			<div class="stat-block">
				<div class="stat">
					<strong>{{ $tr("Level") }}<br />{{ $tr("Experience") }}</strong>
					<span>{{ level }}<br />{{ exp }} / {{ next }}</span>
				</div>
				<div class="stat">
					<strong>{{ $tr("Virtue") }}<br />{{ $tr("Evil") }}</strong>
					<span>
						{{ Math.floor(player.virtue.valueOf()) }}<br />{{ Math.floor(player.evilamt.valueOf()) }}
					</span>
				</div>
				<div class="stat" @mouseenter.capture.stop="itemOver($event, notorietyTip)">
					<strong>{{ $tr("Notoriety:") }}</strong>
					<span>{{ Math.floor(player.fame.valueOf()) }}</span>
				</div>
			</div>
			<h4 class="section-header">{{ $tr("Combat") }}</h4>
			<div class="stat-block">
				<div class="stat" @mouseenter.capture.stop="itemOver($event, defenseTip)">
					<strong>{{ $tr("Defense:") }}</strong>
					<span>{{ defense }} ({{ (100 - 100 * player.getDefenseMultiplier()).toFixed(1) }}%)</span>
				</div>
				<div class="stat" @mouseenter.capture.stop="itemOver($event, dodgeTip)">
					<strong>{{ $tr("Dodge:") }}</strong>
					<span>{{ dodge }} ({{ (100 * player.getDodgeChance()).toFixed(1) }}%)</span>
				</div>
				<div class="stat" v-if="thorns > 0" @mouseenter.capture.stop="itemOver($event, thornsTip)">
					<strong>{{ $tr("Thorns:") }}</strong>
					<span>{{ thorns }}</span>
				</div>
				<!--
				<div v-if = "player.stat_reflect>0" class="stat" @mouseenter.capture.stop="itemOver($event, reflectTip)">
					<strong>Reflect:</strong>
					<span>{{ reflect }}%</span>
				</div>
				-->
				<div class="stat" @mouseenter.capture.stop="itemOver($event, hitTip)">
					<strong>{{ $tr("Hit Bonus:") }}</strong>
					<span>{{ precise(tohit) }}</span>
				</div>
				<div class="stat" @mouseenter.capture.stop="itemOver($event, delay)">
					<strong>{{ $tr("Speed:") }}</strong>
					<span>{{ speed }}</span>
				</div>
				<div class="stat" @mouseenter.capture.stop="itemOver($event, luckTip)">
					<strong>{{ $tr("Luck:") }}</strong>
					<span>{{ luck }}</span>
				</div>
				<div v-if="chainhit > 0">
					<div class="stat" @mouseenter.capture.stop="itemOver($event, chainhitTip)">
						<strong>{{ $tr("Extra Attacks:") }}</strong>
						<span>{{ chainhit }}</span>
					</div>
				</div>
				<div v-if="chaincast > 0">
					<div class="stat" @mouseenter.capture.stop="itemOver($event, chaincastTip)">
						<strong>{{ $tr("Extra Spell Casts:") }}</strong>
						<span>{{ chaincast }}</span>
					</div>
				</div>
			</div>
			<div>
				<h4 class="section-header">{{ $tr("Global Potencies") }}</h4>
				<div class="stat-block">
					<template v-for="(r, k) in globalPotencies" :key="k">
						<div class="stat">
							<strong>{{ $trName(r, r.name) }}</strong>
							<span>{{ precise(r.value) }}%</span>
						</div>
					</template>
				</div>
				<h4 class="section-header">{{ $tr("Potencies") }}</h4>
				<div class="stat-block">
					<template v-for="(r, k) in schoolPotencies" :key="k">
						<div class="stat">
							<strong>{{ $trName(r, r.name) }}</strong>
							<span>{{ precise(r.value) }}%</span>
						</div>
					</template>
				</div>
				<h4 class="section-header">{{ $tr("Status Negation") }}</h4>
				<div class="stat-block">
					<template v-for="(r, k) in player.negate" :key="k">
						<div class="stat">
							<strong>{{ $tr(k.toString().toTitleCase()) }}</strong>
							<span>{{ floor(r.value) }}%</span>
						</div>
					</template>
				</div>
				<h4 class="section-header">{{ $tr("Resists") }}</h4>
				<div class="stat-block">
					<template v-for="(r, k) in orderedResist" :key="k">
						<div class="stat">
							<strong>{{ $tr(k.toString().toTitleCase()) }}</strong>
							<span>
								{{ floor(r) }} ({{ (100 - 100 * player.getResistMultiplier(k)).toFixed(1) }}%)
							</span>
						</div>
					</template>
				</div>
			</div>
		</div>
		<upgrades></upgrades>
	</div>
</template>

<style scoped>
/* The layout follows the width of the panel, not of the window: the panel shares the row with
   other columns and its width also depends on the font size. Nothing here has a fixed column count. */
.player-view {
	display: flex;
	flex-flow: row wrap;
	align-items: flex-start;
	gap: var(--md-gap) 1rem;
	margin: var(--md-gap);
}

/* side by side while both fit, otherwise upgrades go below and take the whole width */
.player-view > .sheet {
	flex: 4 1 24rem;
	min-width: 0;
}

.player-view > .allupgrades {
	flex: 1 1 12rem;
	min-width: 0;
}

.identity {
	display: flex;
	flex-flow: row wrap;
	align-items: center;
	gap: 0 1rem;
}

.identity h3 {
	flex: 2 1 14rem;
	min-width: 0;
}

.identity > span {
	flex: 1 1 10rem;
	min-width: 0;
	overflow-wrap: break-word;
}

div.player-view input[type="text"] {
	border: none;
	background: transparent;
	cursor: text;
	font-size: 1em;
	margin: 10px;
	max-width: calc(100% - 20px);
	position: relative;
}

.player-view .section-header {
	width: 100%;
	text-align: center;
	text-decoration: underline;
	padding-top: 8px;
	margin-bottom: 4px;
}

.player-view .stat-block {
	display: grid;
	grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
	align-items: start;
	column-gap: 1.25rem;
}

button.titleConfig {
	padding: 0;
	margin: 0;
	width: 20px;
}

button.titleConfig::after {
	content: "\2699";
}

.stat-block .slotpick {
	min-width: 0;
	text-align: center;
}

.stat-block .stat {
	display: flex;
	justify-content: space-between;
	gap: 0.5rem;
	margin: 4px 0;
}

.stat strong {
	min-width: 0;
	overflow-wrap: break-word;
}

.stat strong::first-letter {
	text-transform: uppercase;
}

.stat span {
	flex: none;
	text-align: right;
	white-space: nowrap;
}
</style>
