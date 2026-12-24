<script>
import { language } from "@/i18n/display";
import { precise } from "@/util/format";

/**
 * Display of CharInfo stub.
 */
export default {
	/**
	 * @property {boolean} active - whether char is currently active.
	 */
	props: ["char", "active"],
	computed: {
		isRussian: () => language.value === "ru",
		/**
		 * @property {object} rollOver - object to display on roll over.
		 */
		rollOver() {},

		empty() {
			return this.char.empty;
		},

		level() {
			return this.char.level;
		},
		gclass() {
			return this.char.gclass;
		},
		fame() {
			return precise(this.char.fame);
		},
	},
};
</script>

<template>
	<div :class="['char-info', empty ? 'empty' : '']">
		<div class="char-stats" v-if="!empty">
			<span class="fld-name">{{ char.name }} {{ char.name == " " ? (isRussian ? "" : "The") : $tr("hall.the", "the") }} {{ $tr(char.title) }}</span>
			<span v-if="gclass">{{ $tr(gclass.toString().toTitleCase()) }}</span>
			<span v-if="level > 0">{{ $tr("Level") }} {{ level }}</span>
			<span v-if="char.fame > 0">{{ $tr("Notoriety:") }} {{ fame }}</span>
			<span v-if="char.titles > 0">{{ $tr("Titles:") }} {{ char.titles }}</span>
		</div>
		<div v-else class="char-stats">
			<span class="fld-name">{{ $tr("Chair Empty") }}</span>
		</div>

		<div class="buttons">
			<button
				type="button"
				class="enter"
				v-if="!active"
				@click="$emit('load', char)"
				@mouseenter.capture.stop="itemOver($event, rollOver)">
				<span v-if="empty">{{ $tr("Begin") }}</span><span v-else>{{ $tr("Awaken") }}</span>
			</button>

			<button type="button" class="dismiss" v-if="!active && !empty" @click="$emit('dismiss', char)">
				{{ $tr("Dismiss") }}
			</button>
			<!--<button type="button" class="dismiss" v-if="killable" @click="$emit('kill',char)">Murder</button>-->
		</div>
	</div>
</template>

<style scoped>
div.char-info {
	display: flex;
	flex-flow: column nowrap;
	border: 1px solid var(--separator-color);
	margin: var(--sm-gap);
	padding: var(--rg-gap);
	border-radius: var(--sm-gap);
	min-height: 12em;
	width: 10em;

	justify-content: space-between;
}

div.char-info .fld-name {
	text-align: center;
	width: 100%;
	font-size: 1.02rem;
	margin-bottom: var(--md-gap);
}

div.char-info div.buttons {
	display: flex;
	flex-flow: column nowrap;
}

div.char-info div.enter {
	width: 78%;
	justify-self: flex-end;
}

div.char-info.empty {
	background-color: var(--odd-list-color);
}

div.char-stats {
	display: flex;
	flex-flow: column nowrap;
}
</style>
