<script>
import { OBSTACLE_TYPES, ATTRITION_TYPES } from "@/siege/zone";
import { precise } from "@/util/format";
import Invader from "@/ui/siege/invader.vue";
import InfoBlock from "@/ui/items/info-block.vue";
import { rangeIsNotZero } from "@/util/util";

export default {
	props: ["zone"],
	components: {
		invader: Invader,
		info: InfoBlock,
	},
	methods: {
		precise,
		rangeIsNotZero,
	},
	computed: {
		conditions() {
			return this.zone.conditions;
		},
		isGroup() {
			return this.zone.type === "zoneGroup";
		},
	},
};
</script>

<template>
	<div class="name-div" @mouseenter.capture.stop="itemOver($event, zone)">
		<span class="name-span">{{ $trName(zone, zone.name.toTitleCase()) }}</span>
	</div>
	<div v-if="isGroup">
		<div class="zone">
			<div class="zone-info" @mouseenter.capture.stop="itemOver($event, zone)">
				<div v-if="conditions && Object.values(conditions.first).length" class="zone-info">
					<div class="header">{{ $tr("Conditions applied to invaders here") }}</div>
					<info :info="conditions" />
				</div>
			</div>
		</div>
		<div v-for="subZone in zone.activeZones">
			<hr />
			<zone :zone="subZone" />
		</div>
	</div>
	<div v-else class="zone">
		<div class="zone-info" @mouseenter.capture.stop="itemOver($event, zone)">
			<div class="info-table">
				<div class="label">{{ $tr(zone.obstacle.toTitleCase()) }} {{ $tr("required:") }}</div>
				<div class="value">{{ precise(zone.length) }}</div>
			</div>
			<div v-if="conditions && Object.values(conditions).length">
				<div class="header">{{ $tr("Conditions applied to invaders here") }}</div>
				<info :info="conditions" />
			</div>
		</div>
		<div class="zone-invaders">
			<div v-for="i in zone.invaders">
				<invader :invader="i" />
			</div>
		</div>
	</div>
</template>

<style scoped>
.name-div {
	display: flex;
	flex-direction: row;
	justify-content: center;
}

.name-span {
	font-size: larger;
	font-weight: bolder;
	text-decoration: underline;
}

.zone {
	display: grid;
	grid-template-columns: [info] 4fr [blank1] 1fr [invaders] 6fr [blank2] 1fr;
}

.zone-info {
	grid-area: info;
	text-align: center;
	justify-content: space-between;
}

.info-table {
	display: grid;
	grid-template-areas: "start label value end";
}

.header {
	align-items: center;
	font-weight: bolder;
	text-decoration: underline;
}

.label {
	font-weight: bold;
	grid-area: label;
}

.value {
	grid-area: value;
}

.zone-invaders {
	grid-area: invaders;
	text-align: center;
}
</style>
