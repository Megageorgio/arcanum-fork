<script>
import Game from "@/game";
import Group from "@/ui/items/npc-group.vue";

export default {
	props: ["combat"],
	components: {
		"npc-group": Group,
	},
};
</script>

<template>
	<div class="combat">
		<npc-group class="group" :npcs="combat.allies" :label='$tr("Allies")' />
		<npc-group class="group" :npcs="combat.enemies" :label='$tr("Enemies")' />
	</div>
</template>

<style scoped>
.combat {
	display: flex;
	justify-content: space-between;
	overflow-y: auto;
	flex-flow: row;
}

.combat .group {
	margin: 0;
	padding: var(--sm-gap);
	width: 48%;
	min-height: 10em;
}
</style>
