<script>
import Game from "@/game";
import { EXPLORE } from "@/values/consts";
import Modal from "@/ui/safeguards/modal.vue";
import { Discoveries, MAX_NOTE, goTo, pathTo, recentItems, saveNow, setNote, unlockTitle } from "./store.js";

/**
 * Reminder for a player who comes back: what is going on, what was discovered last and a note.
 * Shows only the current state, nothing is calculated for the time away.
 *
 * @emits go - the player has chosen a section to look at.
 */
export default {
	components: { modal: Modal },
	emits: ["close", "go"],
	beforeCreate() {
		this.MAX_NOTE = MAX_NOTE;
	},
	beforeUnmount() {
		saveNow();
	},
	computed: {
		explore() {
			return Game.state.explore;
		},
		locale() {
			return this.explore.locale;
		},
		activities() {
			return Game.state.runner.actives.filter(it => it.type !== EXPLORE);
		},
		recent() {
			return recentItems().map(it => ({ id: it.id, it, title: unlockTitle(it), open: !!pathTo(it) }));
		},
		note: { get: () => Discoveries.data.note, set: setNote },
	},
	methods: {
		saveNow,
		percent(it) {
			return it.length ? " " + Math.floor(it.percent()) + "%" : "";
		},
		// the same name as in the list of running tasks.
		activity(it) {
			return (it.verb ? this.$tr(it.verb) : this.$trName(it, it.name.toTitleCase())) + this.percent(it);
		},
		go(it) {
			if (!goTo(it)) return;
			this.$emit("go");
			this.$emit("close");
		},
	},
};
</script>

<template>
	<modal :title="$tr('Where I left off')" @close="$emit('close')">
		<div class="part">
			<div class="head">{{ $tr("Now") }}</div>
			<div v-if="locale">
				{{ $tr("Location") }}: {{ $trName(locale, locale.name.toTitleCase()) }}{{ percent(locale) }}
				<template v-if="!explore.running">({{ $tr("stopped") }})</template>
			</div>
			<div v-for="it in activities" :key="it.id" class="item-name">{{ activity(it) }}</div>
			<div v-if="!locale && !activities.length">{{ $tr("Idle") }}</div>
		</div>

		<div class="part">
			<div class="head">{{ $tr("Latest discoveries") }}</div>
			<div v-for="{ id, it, title, open } in recent" :key="id">
				<button v-if="open" type="button" class="link item-name" @click="go(it)">{{ $trLog(title) }}</button>
				<span v-else class="item-name">{{ $trLog(title) }}</span>
			</div>
			<div v-if="!recent.length">{{ $tr("None") }}</div>
		</div>

		<div class="part">
			<label class="head" :for="elmId('note')">{{ $tr("Note for this character") }}</label>
			<textarea :id="elmId('note')" v-model="note" rows="3" :maxlength="MAX_NOTE" @change="saveNow"></textarea>
		</div>

		<template #buttons>
			<button type="button" @click="$emit('close')">{{ $tr("Close") }}</button>
		</template>
	</modal>
</template>

<style scoped>
.part + .part {
	margin-top: var(--rg-gap);
}

.head {
	display: block;
	font-weight: bold;
	margin-bottom: var(--tiny-gap);
}

textarea {
	display: block;
	width: 100%;
	resize: vertical;
	font: inherit;
	color: inherit;
	background: inherit;
	border: 1px solid var(--separator-color);
	border-radius: var(--sm-radius);
	padding: var(--sm-gap);
}
</style>
