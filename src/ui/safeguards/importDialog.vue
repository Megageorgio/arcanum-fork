<script>
import Game from "@/game";
import Profile from "modules/profile";
import { language } from "@/i18n/display";
import Modal from "@/ui/safeguards/modal.vue";
import { HALL, otherSlot } from "@/ui/safeguards/saveFile.js";
import { APPLYING, ERROR, READING, READY, SaveImport, cancelImport, pendingSave } from "@/ui/safeguards/saveImport.js";

const HALL_NAME = "Wizard's Hall";

/**
 * Shows what is in a save file and what it replaces. Names come from the file or from the player: never translate them.
 */
export default {
	emits: ["confirm"],
	components: { modal: Modal },
	data() {
		return { load: SaveImport };
	},
	beforeCreate() {
		Object.assign(this, { APPLYING, ERROR, READING, READY });
	},
	computed: {
		isHall() {
			return this.load.type === HALL;
		},
		time() {
			const time = this.load.info.time;
			return time && new Date(time).toLocaleString(language.value);
		},
		hallName() {
			const name = this.load.info.name;
			return !name || name === HALL_NAME ? this.$tr(HALL_NAME) : name;
		},
	},
	methods: {
		cancel: cancelImport,
		canExport: () => Game.loaded,
		hasHall: () => Profile.hasHall(),
		/** Wizards who lose their place. */
		replaced() {
			const player = Game.state?.player;
			const current = player ? [{ name: player.name, level: +player.level }] : [];
			if (this.isHall) {
				return this.hasHall() ? Profile.hall.chars.filter(c => !c.empty).map(c => ({ name: c.name, level: +c.level })) : current;
			}
			const other = otherSlot(pendingSave(), Profile.hall);
			return other ? [{ name: other.name, level: +other.level }] : current;
		},
	},
};
</script>

<template>
	<modal v-if="load.stage" :title="$tr('Load Save File')" :busy="load.stage === APPLYING" @close="cancel">
		<div class="file">{{ load.file }}</div>

		<div v-if="load.stage === READING" role="status">{{ $tr("Reading the file...") }}</div>
		<div v-else-if="load.stage === APPLYING" role="status">{{ $tr("Loading the file...") }}</div>
		<div v-else-if="load.stage === ERROR" role="alert">
			<div class="warn-text">{{ $tr(load.error) }}</div>
			<div v-if="load.note">{{ $tr(load.note) }}</div>
		</div>
		<template v-else>
			<template v-if="isHall">
				<div>{{ $tr("Save of the whole Hall:") }} {{ hallName }}</div>
				<ul>
					<li v-for="(it, ind) in load.info.wizards" :key="ind">
						<b>{{ it.name ?? $tr("No name") }}</b>
						<span v-if="it.level !== null">, {{ $tr("Level:") }} {{ it.level }}</span>
						<span v-if="it.current" class="note-text mark">{{ $tr("(active)") }}</span>
						<span v-if="it.missing" class="warn-text mark">{{ $tr("(progress is not in the file)") }}</span>
					</li>
				</ul>
				<div v-if="load.info.noUpgrades" class="warn-text">
					{{ $tr("Hall Upgrades") }}: {{ $tr("(progress is not in the file)") }}
				</div>
			</template>
			<template v-else>
				<div>{{ $tr("Save of one wizard:") }}</div>
				<div>
					<b>{{ load.info.name ?? $tr("No name") }}</b>
					<span v-if="load.info.level !== null">, {{ $tr("Level:") }} {{ load.info.level }}</span>
				</div>
				<div v-if="time">{{ $tr("Last played:") }} {{ time }}</div>
			</template>

			<div class="replaced" v-if="replaced().length">
				<div>{{ $tr(isHall && hasHall() ? "Replaces the current Hall:" : "Replaces the wizard:") }}</div>
				<ul>
					<li v-for="(it, ind) in replaced()" :key="ind">
						<b>{{ it.name }}</b>, {{ $tr("Level:") }} {{ it.level }}
					</li>
				</ul>
			</div>

			<div class="warn-text">{{ $tr("Progress which is not exported will be lost.") }}</div>
			<div v-if="canExport()">
				{{ $tr("Export the current progress:") }}
				<button type="button" @click="emit('save-file-check', $event)">{{ $tr("Get Save") }}</button>
				<button type="button" v-if="hasHall()" @click="dispatch('hall-file', $event)">{{ $tr("Hall Save") }}</button>
			</div>
		</template>

		<template #buttons>
			<button type="button" v-if="load.stage === READY" @click="$emit('confirm')">{{ $tr("Load This File") }}</button>
			<button type="button" v-if="load.stage === ERROR" @click="cancel">{{ $tr("Close") }}</button>
			<button type="button" v-else :disabled="load.stage === APPLYING" @click="cancel">{{ $tr("Cancel") }}</button>
		</template>
	</modal>
</template>

<style scoped>
.file {
	font-style: italic;
	margin-bottom: var(--md-gap);
}

ul {
	margin: var(--sm-gap) 0;
	padding-left: 1.5em;
}

.mark {
	margin-left: var(--md-gap);
}

.replaced {
	margin: var(--md-gap) 0;
}

button {
	padding: var(--sm-gap) var(--md-gap);
}

@media (max-width: 800px), (hover: none) {
	button {
		min-height: 44px;
	}
}
</style>
