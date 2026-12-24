<script>
import Profile from "modules/profile";
import LoginStatus from "@/ui/components/loginStatus.vue";
import { language, setLanguage } from "@/i18n/display";

export default {
	computed: {
		selectedLanguage: {
			get: () => language.value,
			set: setLanguage,
		},
		hasHall() {
			return Profile.hasHall();
		},
		VERSION() {
			return __VERSION.replace(/^unstable /, "fork by m ");
		},
	},
	created() {
		this.Profile = Profile;
	},
	components: {
		login: LoginStatus,
	},
	methods: {
		fileSelect(e) {
			e.stopPropagation();
			e.preventDefault();
			const files = [...e.target.files];
			// choosing the same file again must work too.
			e.target.value = "";
			this.dispatch("load-file", files);
		},
		fileDrop(e) {
			e.stopPropagation();
			e.preventDefault();
			e.currentTarget.classList.remove("hilite");
			const dt = e.dataTransfer;
			this.dispatch("load-file", dt.files);
		},
		fileDrag(e) {
			e.stopPropagation();
			e.preventDefault();
			e.currentTarget.classList.add("hilite");
		},
		dragOut(e) {
			e.stopPropagation();
			e.preventDefault();
			e.currentTarget.classList.remove("hilite");
		},
	},
};
</script>

<template>
	<div class="top-bar">
		<span class="load-opts">
			<login v-if="Profile.CLOUD" />
			<button type="button" @click="dispatch('save')">{{ $tr("Save") }}</button>
			<button type="button" @click="dispatch('load')">{{ $tr("Load") }}</button>
			<button type="button" @click="emit('save-file-check', $event)">{{ $tr("Get Save") }}</button>
			<button type="button" v-if="hasHall" class="text-button" @click="dispatch('hall-file', $event)">
				{{ $tr("Hall Save") }}
			</button>
			<!--<input type="file" name="[File]" accept="text/json" @change="fileDrop">-->
			<button
				type="button"
				id="drop-file"
				@click="$refs.fileInput.click()"
				@drop="fileDrop"
				@dragover="fileDrag"
				@dragleave.capture.stop="dragOut"
				name="[Load Save]">
				{{ $tr("[Load Save]") }}
			</button>
			<input ref="fileInput" type="file" @change="fileSelect" accept="text/json text/*" />
		</span>
		<span class="items">
			<slot name="center"></slot>
		</span>
		<span class="link-bar">
			<select v-model="selectedLanguage" class="language" :aria-label='$tr("Language")' :title='$tr("Language")'>
				<option value="en" lang="en">English</option>
				<option value="ru" lang="ru">Русский</option>
			</select>
			<a class="item" href="https://discord.gg/bCABC96" target="_blank">Discord</a>
			<a class="item" href="https://www.reddit.com/r/wizrobe/" target="_blank">Reddit</a>
			<span class="vers item">{{ VERSION }}</span>
			<button type="button" class="text-button item" @click="$emit('open-settings')" :aria-label='$tr("Settings")' :title='$tr("Settings")'>&#9881;</button>
		</span>
	</div>
</template>

<style scoped>
.top-bar {
	display: inline-flex;
	flex-flow: row wrap;
	flex-shrink: 0;
	justify-content: flex-start;
	align-content: center;
	border-bottom: 1px solid var(--separator-color);
	min-height: 52px;
}

.top-bar .load-opts {
	display: inline-flex;
	flex-flow: row wrap;
	min-width: 25%;
	max-width: 100%;
}

.top-bar .load-opts button {
	flex: 1 1 auto;
}

.top-bar .items {
	display: flex;
	flex-flow: row nowrap;
	justify-self: flex-end;
	margin-left: var(--md-gap);
	text-transform: capitalize;
	/* status effects scroll inside, they must not push the settings button away */
	flex: 1 1 8rem;
	min-width: 0;
}

.top-bar .link-bar {
	display: flex;
	flex-flow: row nowrap;
	justify-content: flex-end;
	flex: 0 0 auto;
	align-items: center;
	font-size: 0.9em;
}

.link-bar .item {
	padding-left: 0.65em;
	padding-right: 0.65em;
}

.language {
	min-width: 6rem;
}

@media (max-width: 760px) {
	.link-bar a.item,
	.link-bar .vers {
		display: none;
	}

	.top-bar .load-opts {
		min-width: 0;
	}
}

input[type="file"] {
	display: none;
}

#drop-file {
	border: var(--tiny-gap) dashed var(--quiet-text-color);
}
</style>
