<script>
import Game from "@/game";
import Settings from "modules/settings";
import { precise } from "@/util/format";

import ItemsBase from "@/ui/itemsBase";

import FilterBox from "@/ui/components/filterbox.vue";
import { HOME } from "@/values/consts";
import { isNew, seen } from "@/ui/discoveries/store.js";
import { hyphenate } from "@/ui/discoveries/hyphenate.js";
import NewDot from "@/ui/discoveries/newDot.vue";

const SORT_COLUMNS = ["Space", "Furnishing"];

/**
 * @emits sell
 */
export default {
	props: ["state", "furnitureFilter", "spaceId"],
	mixins: [ItemsBase],
	components: {
		filterbox: FilterBox,
		"new-dot": NewDot,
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
			sortColumn: SORT_COLUMNS.includes(opts.sortColumn) ? opts.sortColumn : null,
			sortDir: opts.sortDir === -1 ? -1 : 1,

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
		isNew,
		seen,
		hyphenate,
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
			this.chkSortDir = this.sort.column == column ? this.sort.dir * -1 : 1;
			this.chkSortMode = column;
			this.dispatch("save-settings");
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
				this.sortDir = Settings.setSubVar(HOME, "sortDir", v);
			},
		},

		/**
		 * The choice is shared by all lists of furniture, but not all of them show the space.
		 */
		sort() {
			if (this.sortColumn == "Space" && !this.space) return { column: null, dir: 1 };
			return { column: this.sortColumn, dir: this.sortDir };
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
			const { column, dir } = this.sort;
			let list = [...this.viewable];

			list = list.sort((a, b) => {
				if (column == "Space") {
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
			if (dir == -1) list = list.reverse();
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
								:class="{ stop: sort.column == 'Space', sortbutton: true }"
								@click="setFurnSort('Space')"
								:textContent="sort.column == 'Space' ? (sort.dir > 0 ? '↑' : '↓') : '↑↓'"></button>
						</th>

						<th class="nameheader">
							{{ $tr("Furnishing") }}
							<button
								type="button"
								:class="{ stop: sort.column == 'Furnishing', sortbutton: true }"
								@click="setFurnSort('Furnishing')"
								:textContent="sort.column == 'Furnishing' ? (sort.dir > 0 ? '↑' : '↓') : '↑↓'"></button>
						</th>

						<th class="countheader">{{ $tr("Owned") }}</th>
						<th />
						<th />
					</tr>
				</thead>
				<tbody>
					<tr
						v-for="it in filtered"
						:key="it.id"
						@focusin="seen(it.id)"
						@mouseenter.capture.stop="
							itemOver($event, it);
							seen(it.id);
						">
						<td class="space" v-if="space">{{ it.cost[spaceId] || it.mod[spaceId] }}</td>

						<template v-if="typeof it.max !== 'undefined'">
							<td class="name">
								{{ hyphenate($trName(it, it.name)) }}<new-dot v-if="isNew(it.id)" :id="it.id" />
							</td>
							<td class="count">{{ it.value.valueOf() }}/{{ precise(it.max.valueOf(), 1, 1) }}</td>
						</template>

						<template v-else-if="it.repeat == true">
							<td class="name">
								{{ hyphenate($trName(it, it.name)) }}<new-dot v-if="isNew(it.id)" :id="it.id" />
							</td>
							<td class="count">{{ it.value.valueOf() }}/∞</td>
						</template>

						<template v-else>
							<td class="name">
								{{ hyphenate($trName(it, it.name)) }}<new-dot v-if="isNew(it.id)" :id="it.id" />
							</td>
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

/* a checkbox stays on the same line as its label */
span.opt {
	display: inline-block;
	white-space: nowrap;
	margin-right: var(--sm-gap);
}

span.sm {
	margin: var(--sm-gap);
}

div.top {
	flex-wrap: wrap;
}

div.home-furniture {
	container-type: inline-size;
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
	/* in a low panel everything scrolls together instead of hiding the list */
	min-height: 14rem;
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

/* numbers end at the same edge, so that their digits line up */
table .count,
table .countheader,
table .space,
table .spaceheader {
	min-width: 6em;
	padding-right: 1em;
	text-align: right;
	font-variant-numeric: tabular-nums;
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

/* takes no width, so that it never goes to a line of its own */
table .name .new-dot {
	margin-right: -0.8rem;
}

/* depends on the panel and the text size, not on the window */
@container (max-width: 30rem) {
	div.top .filter-box {
		display: flex;
		align-items: center;
		min-width: 0;
		max-width: 100%;
	}

	div.top .filter-box :deep(input) {
		flex: 0 1 auto;
		min-width: 0;
	}

	/* by class, because the list of the domain has no space column */
	.home-furniture table tbody tr > .name {
		flex-basis: 40%;
	}

	.home-furniture table tbody tr > .count {
		flex-basis: 20%;
	}

	/* long titles must not run into the next column */
	.home-furniture table thead tr {
		flex-wrap: wrap;
		gap: var(--sm-gap) var(--md-gap);
	}

	.home-furniture table thead tr > *:nth-child(n) {
		flex: 0 1 auto;
		padding: 0;
		text-align: left;
	}

	.home-furniture table th {
		font-size: 0.85em;
		overflow-wrap: anywhere;
	}

	/* the list scrolls together with the filters */
	div.furniture-wrapper {
		height: auto;
		min-height: 0;
		overflow: visible;
	}

	table .count,
	table .countheader,
	table .space,
	table .spaceheader {
		min-width: 0;
		padding-right: var(--sm-gap);
	}

	table .name,
	table .nameheader {
		min-width: 0;
		padding-left: var(--sm-gap);
	}
}

/* too narrow for one line: the count and the buttons go below the name */
@container (max-width: 23rem) {
	.home-furniture table tbody tr {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto auto;
		gap: var(--sm-gap);
	}

	.home-furniture table td.space {
		grid-area: 1 / 1;
		width: 2rem;
		margin: 0;
	}

	.home-furniture table td.name {
		grid-area: 1 / 2 / 2 / 5;
		overflow-wrap: anywhere;
	}

	.home-furniture table td.count {
		grid-area: 2 / 2;
		align-self: center;
	}

	.home-furniture table td.count + td {
		grid-area: 2 / 3;
	}

	.home-furniture table td.count + td + td {
		grid-area: 2 / 4;
	}
}

table tr:nth-child(2n) {
	background: var(--odd-list-color);
}
.sortbutton {
	align-self: flex-start;
}
</style>
