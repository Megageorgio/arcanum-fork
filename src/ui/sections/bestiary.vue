<script>
import Game from "@/game";
import ItemBase from "@/ui/itemsBase";
import FilterBox from "@/ui/components/filterbox.vue";
import { searchRegex } from "@/util/search";
import { TRY_USE } from "@/events";
import { NpcLoreLevels } from "@/values/craftVars";
import Menu from "@/ui/components/menu.vue";

export default {
	mixins: [ItemBase],
	data() {
		return {
			filtered: null,
			fltSummon: false,
			sortBy: "level",
			sortOrder: 1,
			loreLevels: {},
			_tab: "Monsters",
		};
	},
	components: {
		filterbox: FilterBox,
		"vue-menu": Menu,
	},
	beforeCreate() {
		this.game = Game;
	},
	methods: {
		tryUse(m) {
			this.emit(TRY_USE, m);
		},

		loreLevel(m) {
			let lore = this.loreLevels[m.kind];
			if (lore === undefined) lore = this.loreLevels[m.kind] = NpcLoreLevels(m.kind, Game);
			return lore;
		},

		setSort(by) {
			if (this.sortBy === by) this.sortOrder = -this.sortOrder;
			else this.sortBy = by;
		},
		searchIt(it, t) {
			const regex = searchRegex(t);
			if (regex.test(it.name)) return true;
			if (regex.test(it.kind)) return true;
			if (it.tags) for (let tag of it.tags) if (tag.includes(t)) return true;
			if (it.result) {
				for (let p in it.result) {
					let data = Game.state.getData(p);
					if (data == null) continue;
					if (data.name.toLowerCase().includes(t.toLowerCase())) return true;
				}
			}
			if (it.loot) {
				for (let p in it.loot) {
					let data = Game.state.getData(p);
					if (data == null) continue;
					if (data.name.toLowerCase().includes(t.toLowerCase())) return true;
				}
			}
			return false;
		},
		canShowBuy(m) {
			return m.space > 0;
		},
		canBuy(m) {
			return m.canUse(this.game) && this.minions.freeSpace() > 0;
		},
		isSummon(m) {
			if (m.hasTag("t_summon")) return " " + this.$tr("(Summon)");
			else return "";
		},
	},
	computed: {
		minions() {
			return Game.state.minions;
		},

		allItems() {
			if (this.tab === "Monsters") return this.allMonsters;
			if (this.tab === "Invaders") return this.allInvaders;
			return null;
		},

		allInvaders() {
			let all = this.game.state.siege.invaderTypes;
			return all.filter(invader => invader.seen);
		},

		allMonsters() {
			let all = this.game.state.monsters;
			var a = [];

			for (let i = all.length - 1; i >= 0; i--) {
				var it = all[i];
				if (it.value > 0 && ((this.fltSummon && it.hasTag("t_summon")) || !this.fltSummon)) a.push(it);
				// if (!it.cost) it['cost'] = npcCost(it);
				else continue;
			}

			return a;
		},

		sorted() {
			let by = this.sortBy;
			let order = this.sortOrder;
			let v1, v2;

			return (this.filtered || this.allItems).sort((a, b) => {
				v1 = a[by];
				v2 = b[by];
				if (v1 > v2) return order;
				else if (v2 > v1) return -order;
				else return 0;
			});
		},

		tab: {
			get() {
				return this._tab;
			},
			set(v) {
				if (v === "Invaders") {
					if (this.sortBy === "value" || this.sortBy === "hp") this.sortBy = "level";
				}
				this._tab = v;
			},
		},
	},
};
</script>

<template>
	<vue-menu v-if="allInvaders.length > 0" :items="['Monsters', 'Invaders']" v-model="tab" />
	<div class="search">
		<filterbox v-model="filtered" :prop="searchIt" :items="allItems" />
		<span class="chkSummons" v-if="tab === 'Monsters'">
			<input :id="elmId('showSummons')" type="checkbox" v-model="fltSummon" />
			<label :for="elmId('showSummons')">{{ $tr("Only Summons") }}</label>
		</span>
	</div>
	<div class="bestiary">
		<div class="char-list">
			<table class="bestiary">
				<tr>
					<th class="table-head" @click="setSort('name')">{{ $tr("Creature") }}</th>
					<th class="table-head" @click="setSort('level')">{{ $tr("Level") }}</th>
					<th class="table-head" @click="setSort('value')">{{ $tr("Slain") }}</th>
					<th v-if="tab === 'Monsters'" class="table-head" @click="setSort('hp')">{{ $tr("Hp") }}</th>
				</tr>
				<tr v-for="m in sorted" :key="m.id" @mouseenter.capture.stop="itemOver($event, m)">
					<th class="lg-name">{{ $trName(m, m.name.toTitleCase()) + isSummon(m) }}</th>
					<td class="num-align">{{ Math.floor(m.level) }}</td>
					<td class="num-align">{{ Math.floor(m.value) }}</td>
					<td v-if="tab === 'Monsters'" class="num-align">{{ Math.floor(m.hp) }}</td>

					<td v-if="canShowBuy(m)">
						<button type="button" @click="tryUse(m)" :disabled="!canBuy(m)">{{ $tr("Buy") }}</button>
					</td>
				</tr>
			</table>
		</div>
	</div>
</template>

<style scoped>
.search {
	margin: 5px;
	display: flex;
	flex-direction: row;
}

.search .chkSummons {
	align-content: center;
	margin: var(--md-gap);
}
tr .table-head {
	cursor: pointer;
	text-decoration: underline;
	user-select: none;
	-moz-user-select: none;
	-webkit-user-select: none;
}

div.bestiary {
	display: flex;
	flex-direction: column;
	margin-left: 0.9em;
	padding: 0;
	margin: 0;
}

.char-list {
	width: 100%;
	padding: 0;
	margin: 0;
	overflow-y: auto;
	margin-bottom: 1rem;
}

table.bestiary {
	border-spacing: var(--sm-gap) 0;
	border-collapse: collapse;
	row-gap: var(--sm-gap);
	column-gap: var(--md-gap);
}

tr:first-child .table-head {
	border-bottom: 1pt solid black;
	margin: var(--sm-gap);
}

.table-head {
	padding: var(--sm-gap) var(--md-gap);
}

td.num-align {
	padding: var(--md-gap);
}
</style>
