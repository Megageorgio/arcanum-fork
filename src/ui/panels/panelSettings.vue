<script>
import { PANELS, allShown, panels, setPanel, showAllPanels } from "./panels.js";

/**
 * Settings: which panels around the current section are shown.
 */
export default {
	beforeCreate() {
		this.PANELS = PANELS;
		this.panels = panels;
	},
	methods: { allShown, setPanel, showAllPanels },
};
</script>

<template>
	<div class="panel-settings" role="group" :aria-labelledby="elmId('panels')">
		<h3 :id="elmId('panels')">{{ $tr("Panels") }}</h3>
		<div class="choices">
			<span v-for="(name, id) in PANELS" :key="id">
				<label :for="elmId('panel-' + id)">{{ $tr(name) }}</label>
				<input
					type="checkbox"
					:id="elmId('panel-' + id)"
					:checked="panels[id]"
					@change="setPanel(id, $event.target.checked)" />
			</span>
		</div>
		<div class="calc-text">
			{{ $tr("Hiding a panel clears nothing. Without vitals, current activities stay below the open section.") }}
		</div>
		<button type="button" data-inspect-pass :disabled="allShown()" @click="showAllPanels">
			{{ $tr("Show all panels") }}
		</button>
	</div>
</template>

<style scoped>
h3 {
	margin: 0.1em 0;
}

.choices {
	display: flex;
	flex-flow: row wrap;
	column-gap: var(--lg-gap);
}
</style>
