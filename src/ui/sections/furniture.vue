<script>
import Game from "@/game";
import Settings from "modules/settings";
import { precise } from "@/util/format";

import ItemsBase from "@/ui/itemsBase";

import FilterBox from "@/ui/components/filterbox.vue";
import { HOME } from "@/values/consts";

/**
 * @emits sell
 */
export default {
	props: ["state", "furnitureFilter", "spaceId"],
	mixins: [ItemsBase],
	components: {
		filterbox: FilterBox,
	},
	emits: ["mouseEnter"],
	data() {
		let opts = Settings.getSubVars(HOME);

		return {
			hallOpen: false,

			/**
			 * @property {boolean} showMaxed
			 */
			showMaxed: opts.hasOwnProperty("showMaxed") ? opts.showMaxed : true,
			showOwned: opts.hasOwnProperty("showOwned") ? opts.showOwned : true,
			showUnowned: opts.hasOwnProperty("showUnowned") ? opts.showUnowned : true,
			showBlocked: opts.hasOwnProperty("showBlocked") ? opts.showBlocked : true,
			sortColumn: null,
			sortDir: 1,

			/**
			 * @property {Item[]} filtered - items after text-search filtering.
			 */
			filtered: null,
		};
	},
	methods: {
		empty() {
			if (!this.spaceId) return false;
			return Math.floor(Game.state.getData(this.spaceId).free()) <= 0;
		},
		precise,
		searchIt(it, target) {
			const groups = target.split("|");
			for (let i = 0; i < groups.length; i++) {
				if (groups[i].length == 0) continue;
				const mandatory = groups[i].split(" ");
				let passed = true;
				for (let j = 0; j < mandatory.length; j++) {
					if (mandatory[j].length == 0) continue;
					const term = mandatory[j].replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
					if (this.crawlItem(it, new RegExp(term, "i"))) continue;
					passed = false;
					break;
				}
				if (passed) return true;
			}
			return false;
		},
		crawlItem(item, regex) {
			if (item.template) return this.crawlTemplate(item.template, regex);
			const items = item.items;
			for (let i = 0; i < items.length; i++) if (this.crawlItem(items[i], regex)) return true;
			return false;
		},
		crawlTemplate(template, regex) {
			//if (template.cost) for (let c in template.cost) if (this.crawlProperty(c, regex)) return true;

			for (let k in template) {
				if (
					k == "desc" ||
					k == "flavor" ||
					k == "require" ||
					k == "buy" ||
					k == "cost" ||
					k == "need" ||
					k == "needtext"
				)
					continue;
				if (this.crawlProperty(template[k], regex)) return true;
			}
			return false;
		},
		crawlObject(obj, regex) {
			for (let k in obj) {
				if (this.crawlProperty(k, regex)) return true;
				if (this.crawlProperty(obj[k], regex)) return true;
			}
			return false;
		},
		crawlProperty(prop, regex) {
			const type = typeof prop;
			if (type == "object" || type == "array") return this.crawlObject(prop, regex);

			if (type != "string") prop = prop.toString();
			const split = prop.split(/\.|=|<|>|!|,|&&|\|\||\(|\)|\+|\-|'/);
			for (let i = 0; i < split.length; i++) {
				const str = split[i];
				if (/^[0-9\*\~\%]*$/.test(str)) continue;
				if (/^[a-zA-Z0-9_ ]*$/.test(str)) {
					const data = Game.state.getData(str);
					if (data) {
						if (regex.test(data.name)) return true;
						continue;
					}
				}
				if (regex.test(str)) return true;
			}
			return false;
		},
		setFurnSort(column) {
			if (this.sortColumn == column) this.sortDir = this.sortDir * -1;
			else {
				this.sortColumn = column;
				this.sortDir = 1;
			}
		},
	},
	computed: {
		chkShowMax: {
			get() {
				return this.showMaxed;
			},
			set(v) {
				this.showMaxed = Settings.setSubVar(HOME, "showMaxed", v);
			},
		},
		chkShowOwned: {
			get() {
				return this.showOwned;
			},
			set(v) {
				this.showOwned = Settings.setSubVar(HOME, "showOwned", v);
			},
		},
		chkShowUnowned: {
			get() {
				return this.showUnowned;
			},
			set(v) {
				this.showUnowned = Settings.setSubVar(HOME, "showUnowned", v);
			},
		},
		chkShowBlocked: {
			get() {
				return this.showBlocked;
			},
			set(v) {
				this.showBlocked = Settings.setSubVar(HOME, "showBlocked", v);
			},
		},

		chkSortMode: {
			get() {
				return this.sortColumn;
			},
			set(v) {
				this.sortColumn = Settings.setSubVar(HOME, "sortColumn", v);
			},
		},
		chkSortDir: {
			get() {
				return this.sortDir;
			},
			set(v) {
				this.sortColumn = Settings.setSubVar(HOME, "sortDir", v);
			},
		},

		homesAvail() {
			return Game.state.homes.filter(v => !this.locked(v));
		},

		space() {
			if (this.spaceId) return Game.state.getData(this.spaceId);
			return null;
		},

		/**
		 * @property {GData[]} furniture - ALL furniture, unsorted.
		 */
		furniture() {
			let s = Game.state;
			const arr = s.filterItems(
				it =>
					it.type === "furniture" ||
					s.typeCost(it.cost, this.spaceId) > 0 ||
					s.typeCost(it.mod, this.spaceId) > 0,
			);
			return this.furnitureFilter ? arr.filter(this.furnitureFilter) : arr;
		},

		viewable() {
			let o = this.showOwned;
			let n = this.showUnowned;
			let b = this.showBlocked;
			let m = this.showMaxed;

			return this.furniture.filter(
				it =>
					!this.reslocked(it) &&
					(o || it.value == 0) &&
					(b || it.canUse(Game)) &&
					(m || !it.maxed()) &&
					(n || it.value > 0),
			);
		},

		sortedViewable() {
			let s = Game.state;
			let list = [...this.viewable];

			list = list.sort((a, b) => {
				if (this.sortColumn == "Space") {
					let v = (s.typeCost(a.mod, this.spaceId) ?? 0) - (s.typeCost(b.mod, this.spaceId) ?? 0);
					if (v !== 0) return v;
					return a.name < b.name ? -1 : 1;
				} else
					return typeof a.name === "string"
						? a.name.localeCompare(b.name, "en", { sensitivity: "base" })
						: a.name < b.name
							? -1
							: 1;
			});
			if (this.sortDir == -1) list = list.reverse();
			return list;
		},
	},
};
</script>

<template>
	<div class="home-furniture">
		<div class="top separate">
			<span>
				<span class="opt">
					<input :id="elmId('showMax')" type="checkbox" v-model="chkShowMax" />
					<label :for="elmId('showMax')">{{ $tr("Maxed") }}</label>
				</span>

				<span class="opt">
					<input :id="elmId('showOwn')" type="checkbox" v-model="chkShowOwned" />
					<label :for="elmId('showOwn')">{{ $tr("Owned") }}</label>
				</span>

				<span class="opt">
					<input :id="elmId('showUnowned')" type="checkbox" v-model="chkShowUnowned" />
					<label :for="elmId('showUnowned')">{{ $tr("Unowned") }}</label>
				</span>

				<span class="opt">
					<input :id="elmId('showBlock')" type="checkbox" v-model="chkShowBlocked" />
					<label :for="elmId('showBlock')">{{ $tr("Blocked") }}</label>
				</span>
			</span>

			<filterbox class="inline" v-model="filtered" :prop="searchIt" :items="sortedViewable" />

			<span class="space" v-if="space">
				{{ $trName(space, space.name) }}: {{ Math.floor(space.free()) }} / {{ Math.floor(space.max.value) }}
			</span>
		</div>

		<div class="warn-text" style="text-align: center" v-if="empty()">
			{{ $tr("No space remaining. Sell items or find a new Home.") }}
			<span v-if="homesAvail.length > 0">
				{{ $tr("If your max gold is not enough to buy a new home, free space for more chests.") }}
			</span>
		</div>

		<div class="furniture-wrapper">
			<table class="furniture">
				<thead>
					<tr>
						<th class="spaceheader" v-if="space">
							{{ $trName(space, space.name) }}
							<button
								type="button"
								:class="{ stop: sortColumn == 'Space', sortbutton: true }"
								@click="setFurnSort('Space')"
								:textContent="sortColumn == 'Space' ? (sortDir > 0 ? '↑' : '↓') : '↑↓'"></button>
						</th>

						<th class="nameheader">
							{{ $tr("Furnishing") }}
							<button
								type="button"
								:class="{ stop: sortColumn == 'Furnishing', sortbutton: true }"
								@click="setFurnSort('Furnishing')"
								:textContent="sortColumn == 'Furnishing' ? (sortDir > 0 ? '↑' : '↓') : '↑↓'"></button>
						</th>

						<th>{{ $tr("Owned") }}</th>
						<th />
						<th />
					</tr>
				</thead>
				<tbody>
					<tr v-for="it in filtered" :key="it.id" @mouseenter.capture.stop="itemOver($event, it)">
						<td class="space" v-if="space">{{ it.cost[spaceId] || it.mod[spaceId] }}</td>

						<template v-if="typeof it.max !== 'undefined'">
							<td class="name">{{ $trName(it, it.name) }}</td>
							<td class="count">{{ it.value.valueOf() }}/{{ precise(it.max.valueOf(), 1, 1) }}</td>
						</template>

						<template v-else-if="it.repeat == true">
							<td class="name">{{ $trName(it, it.name) }}</td>
							<td class="count">{{ it.value.valueOf() }}/∞</td>
						</template>

						<template v-else>
							<td class="name">{{ $trName(it, it.name) }}</td>
							<td class="count">{{ it.value.valueOf() }}/1</td>
						</template>

						<td>
							<span v-if="it.maxed()" class="sm">{{ $tr("Max") }}</span>
							<button
								v-else
								type="button"
								:disabled="!it.canUse()"
								class="buy-btn"
								@click="emit('upgrade', it)">
								{{ $tr("Buy") }}
							</button>
						</td>

						<td>
							<button type="button" :disabled="it.value <= 0" class="sell-btn" @click="emit('sell', it)">
								{{ $tr("Sell") }}
							</button>
						</td>
					</tr>
				</tbody>
			</table>
		</div>
	</div>
</template>

<style scoped>
span.space {
	text-align: center;
	margin: 0px var(--lg-gap);
}

span.sm {
	margin: var(--sm-gap);
}

div.top {
	flex-wrap: wrap;
}

div.home-furniture {
	width: 100%;
	overflow-y: auto;
	height: 100%;
	flex-direction: column;
	margin-bottom: var(--md-gap);
}

div.furniture-wrapper {
	width: 100%;
	overflow-y: auto;
	height: 100%;
	flex-direction: column;
	margin-bottom: var(--md-gap);
}

.home-furniture table {
	text-transform: capitalize;
	flex-grow: 1;
	border-spacing: 0;
	flex: 1;
	min-height: 0;
	width: 100%;
	max-width: 30rem;
	display: flex;
	flex-direction: column;
}

.home-furniture table tr {
	display: flex;
	padding: var(--sm-gap);
}

.home-furniture table thead {
	position: sticky;
	top: 0;
	background: var(--header-background-color);
	z-index: 1;
}

.home-furniture table tr > *:nth-child(1) {
	flex-basis: 20%;
}

.home-furniture table tr > *:nth-child(2) {
	flex-basis: 40%;
}

.home-furniture table tr > *:nth-child(3) {
	flex-basis: 20%;
}

.home-furniture table tr button {
	margin: 0;
	font-size: 0.75em;
}

table .count,
table .space {
	min-width: 6em;
	text-align: center;
}
table .spaceheader {
	min-width: 6em;
	text-align: center;
}
table .name {
	padding: 0 var(--md-gap) 0 0.9rem;
	min-width: 10em;
	text-align: left;
}
table .nameheader {
	padding: 0 var(--md-gap) 0 0.9rem;
	min-width: 10em;
	text-align: center;
}

@media (max-width: 800px) {
	table .count,
	table .space,
	table .spaceheader {
		min-width: 0;
	}

	table .name,
	table .nameheader {
		min-width: 0;
		padding-left: var(--sm-gap);
	}
}

table tr:nth-child(2n) {
	background: var(--odd-list-color);
}
.sortbutton {
	align-self: flex-start;
}
</style>
