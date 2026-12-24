<script>
import { precise } from "@/util/format";
import { OBSTACLE_TYPES, ATTRITION_TYPES } from "@/siege/zone";
import ProgBar from "@/ui/components/progbar.vue";

const OBSTACLE_COLORS = new Map([
	["travel", "blue"],
	["battle", "red"],
]);

const ATTRITION_COLORS = new Map([
	["health", "red"],
	["morale", "yellow"],
]);

export default {
	props: ["invader"],
	components: {
		prog: ProgBar,
	},
	methods: {
		precise,
	},
	computed: {
		attrition() {
			const arr = ATTRITION_TYPES.map(type => {
				return { key: type, value: this.invader.resilience[type] };
			});
			return arr.filter(attrition => attrition.value.max > 0);
		},
		progressColor() {
			return OBSTACLE_COLORS.get(this.obstacle) ?? "gray";
		},
		obstacle() {
			return this.invader.currentObstacle;
		},
		obstacleMax() {
			return +this.invader.zone.length;
		},
		attritionColors() {
			return ATTRITION_COLORS;
		},
	},
};
</script>

<template>
	<div class="invader" @mouseenter.capture.stop="itemOver($event, invader)">
		<div class="name-div">
			<span class="name-span">
				<span>{{ $trName(invader, invader.name.toTitleCase()) }} </span>
			</span>
		</div>
		<div v-if="obstacle">
			<prog
				type="obstacle"
				:label="obstacle.toTitleCase()"
				:color="progressColor"
				:max="obstacleMax"
				:value="invader.progress" />
		</div>
		<div class="attrition">
			<div v-for="a in attrition">
				<prog
					type="attrition"
					:label="a.key.toTitleCase()"
					:color="attritionColors.get(a.key)"
					:max="+a.value.max"
					:value="+a.value"
					:smallbar="true" />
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
	font-weight: bolder;
	text-decoration: underline;
}
</style>
