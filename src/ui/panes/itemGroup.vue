<script>
import { ResourceText } from "@/visuals/resourceHints.js";
import Game from "@/game";
import ItemsBase from "ui/itemsBase";
import { isFull } from "@/ui/resources/limits.js";
import { isGroupOpen, setGroupOpen } from "@/ui/resources/pins.js";
import { formatNumber } from "@/util/format";
import { RollOver } from "ui/popups/itemPopup.vue";
export default {
	components: { ResourceText },
	/**
	 * @property {string} group - displayed group name.
	 * @property {object<string,boolean>} - elements to hide.
	 */
	props: ["items", "group", "hide"],
	mixins: [ItemsBase],
	methods: {
		formatNumber: formatNumber,
		isFull,
		toggle() {
			this.isOpen = setGroupOpen(Game.state.pid, this.group, !this.isOpen);
		},
		resourceClass(resourceID) {
			return {
				"res-consumed": this.consumedResourcesList.has(resourceID),
				"res-produced": this.producedResourcesList.has(resourceID),
				"res-both": this.bothResourcesList.has(resourceID),
			};
		},
	},
	data() {
		return {
			isOpen: isGroupOpen(Game.state.pid, this.group),
		};
	},
	computed: {
		shown() {
			let a = [];
			let len = this.items.length;
			for (let i = 0; i < len; i++) {
				let it = this.items[i];
				if (!this.reslocked(it) && !this.hide[it.id]) a.push(it);
			}

			return a;
		},
		consumedResourcesList() {
			return RollOver.consumedResources;
		},
		producedResourcesList() {
			return RollOver.producedResources;
		},
		bothResourcesList() {
			return RollOver.bothResources;
		},
	},
};
</script>

<template>
	<div v-if="shown.length > 0">
		<div class="groupTitle separate" @click="toggle">
			<span>{{ $tr(group) }}</span>
			<span class="arrows">{{ isOpen ? "▼" : "▲" }}</span>
		</div>
		<div v-if="isOpen">
			<div
				class="rsrc separate hidable"
				v-for="it in shown"
				:data-key="it.id"
				:key="it.id"
				:class="resourceClass(it.id)"
				@mouseenter.capture.stop="itemOver($event, it)">
				<span class="item-name"><ResourceText :resource="it.id" :text="$trName(it, it.name)" /></span>
				<span class="num-align" :class="{ 'at-limit': isFull(it) }">
					{{ formatNumber(it.value.value > 0 ? Math.floor(it.value.value) : 0)
					}}<template v-if="it.max && it.max.value >= 0">/<wbr />{{ formatNumber(it.max.value) }}</template>
					<span class="sr-word" v-if="isFull(it)">{{ $tr("Full") }}</span>
				</span>
				<!--<td>{{ it.delta != 0 ? '&nbsp;(' + it.delta.toFixed(2) + '/t )' : ''}}</td>-->
			</div>
		</div>
	</div>
</template>

<style scoped>
div.groupTitle {
	cursor: pointer;
	text-transform: capitalize;
	color: var(--title-text-color);
	border: 1px solid var(--list-header-border);
	background-color: var(--list-header-color);
	padding: 1px;
	margin: -1px 0 0 0px;
}

@supports (-moz-appearance: button) and (contain: paint) {
	div.groupTitle {
		cursor: pointer;
		text-transform: capitalize;
		color: var(--title-text-color);
		border: 1px solid var(--list-header-border);
		background-color: var(--list-header-color);
	}
}

/* the amount moves to the next line when the longest word of the name leaves no room for it */
.rsrc {
	flex-wrap: wrap;
}

.rsrc .item-name {
	flex: 1;
	box-sizing: border-box;
	max-width: 100%;
	/* unlike "anywhere", only breaks words longer than the whole line */
	overflow-wrap: break-word;
	color: #999;
	padding-right: var(--sm-gap);
}

.rsrc .num-align {
	margin-left: auto;
}

/* a full resource is framed, the card says it in words */
.at-limit {
	position: relative;
	outline: 1px solid currentColor;
	outline-offset: -1px;
	border-radius: var(--tiny-radius);
	padding: 0 0.25em;
}

.sr-word {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
	white-space: nowrap;
}

.res-consumed {
	background-color: rgba(200, 50, 50, 0.25);
}

.res-produced {
	background-color: rgba(50, 180, 50, 0.25);
}

.res-both {
	background-color: rgba(200, 180, 50, 0.25);
}
</style>
