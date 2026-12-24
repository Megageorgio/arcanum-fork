<script>
import Game from "@/game";
import settings from "@/modules/settings";
import { centerXY, positionAt } from "@/ui/popups/popups.js";
import { GOAL_TIP, HOBBY_TIP, TO_GOALS_TIP, TO_HOBBIES_TIP } from "@/ui/inspect/marks.js";

/**
 * Popup Activities Manager.
 */
export default {
	mixins: [],
	data() {
		return {
			/**
			 * force refresh when array keys swapped.
			 */
			activeKey: 0,
			waitKey: 0,
		};
	},
	created() {
		Object.assign(this, { GOAL_TIP, HOBBY_TIP, TO_GOALS_TIP, TO_HOBBIES_TIP });
	},
	mounted() {
		if (this.elm) positionAt(this.$el, this.elm, 0);
		else centerXY(this.$el, 0.2);
	},
	computed: {
		runner() {
			return Game.runner;
		},

		actives() {
			return this.runner.actives;
		},

		activesLen() {
			return this.actives.length;
		},

		waiting() {
			return this.runner.waiting;
		},
		/**
		 * reversed clone of pursuit items.
		 * @property {DataList>Inventory}
		 */
		hobbies() {
			return this.runner.hobbies.items;
		},
		goals() {
			return this.runner.goals.items;
		},
		ensureMaxProduction: {
			get() {
				return settings.getSubVars("ensureMaxProduction");
			},
			set(v) {
				settings.set("ensureMaxProduction", v);
			},
		},
	},
	methods: {
		moveActive(task, amt) {
			this.runner.moveActive(task, amt);
		},

		removeActive(t) {
			this.runner.stopTask(t);
		},

		moveWaiting(task, amt) {
			this.runner.moveWaiting(task, amt);
		},

		removeWait(t) {
			this.runner.removeWait(t);
		},

		movePursuit(task, amt) {
			this.runner.hobbies.move(task, amt);
		},

		removePursuit(t) {
			this.runner.hobbies.remove(t);
		},
		moveGoal(task, amt) {
			this.runner.goals.move(task, amt);
		},

		removeGoal(t) {
			this.runner.goals.remove(t);
		},
	},
};
</script>

<template>
	<div class="popup activities">
		<div class="popup-close" @click="$emit('close')">X</div>
		<div
			@mouseenter.capture.stop="
				itemOver($event, 'Actions will only be performed if their outputs can be fully collected')
			">
			<label :for="elmId('ensure-max')">{{ $tr("Maximized efficiency mode") }}</label>
			<input type="checkbox" :id="elmId('ensure-max')" v-model="ensureMaxProduction" />
		</div>
		<div class="section" :key="'k' + activeKey">
			<header>{{ $tr("Activities (") }}{{ activesLen }}/{{ runner.max }})</header>
			<div v-for="(t, ind) in actives" :key="'a' + ind" class="task-info">
				<button type="button" class="stop" @click="removeActive(t)">X</button>
				<span class="task-name">{{ $trName(t, t.name.toTitleCase()) }}</span>
				<button
					type="button"
					v-if="runner.canPursuit(t)"
					:class="['mark', 'pursuit', hobbies.includes(runner.baseTask(t)) ? 'current' : '']"
					:aria-pressed="hobbies.includes(runner.baseTask(t))"
					@mouseenter.capture.stop="itemOver($event, HOBBY_TIP)"
					@click="runner.togglePursuit(t)">
					{{ $tr("Hobby") }}
				</button>
				<button
					type="button"
					v-if="runner.canGoal(t)"
					:class="['mark', 'goal', goals.includes(runner.baseTask(t)) ? 'current' : '']"
					:aria-pressed="goals.includes(runner.baseTask(t))"
					@mouseenter.capture.stop="itemOver($event, GOAL_TIP)"
					@click="runner.toggleGoal(t)">
					{{ $tr("Goal") }}
				</button>
				<div v-if="actives.length > 1">
					<button type="button" @click="moveActive(t, -1)" :disabled="ind === 0">↑</button>
					<button type="button" @click="moveActive(t, 1)" :disabled="ind + 1 === actives.length">↓</button>
				</div>
			</div>
			<div class="relative" v-for="n in Math.max(Math.floor(runner.max - runner.actives.length), 0)">
				<button type="button" class="stop" disabled>X</button>
				<span>{{ $tr("Idle") }}</span>
			</div>
		</div>

		<div class="section">
			<header>{{ $tr("Goals (") }}{{ goals.length }}/{{ runner.goals.max }})</header>
			<div v-if="goals.length === 0 && runner.goals.max < 1" class="note-text">{{ $tr("None") }}</div>
			<div v-else>
				<div v-for="(t, ind) in goals" :key="'p' + ind" class="task-info">
					<button type="button" class="stop" @click="removeGoal(t)">X</button>
					<span class="task-name">{{ $trName(t, t.name.toTitleCase()) }}</span>
					<button
						type="button"
						v-if="runner.hobbies.max > 0"
						:class="['mark', 'pursuit', hobbies.includes(runner.baseTask(t)) ? 'current' : '']"
						@mouseenter.capture.stop="itemOver($event, TO_HOBBIES_TIP)"
						@click="removeGoal(t) + runner.togglePursuit(t)">
						{{ $tr("Hobby") }}
					</button>
					<div v-if="goals.length > 1">
						<button type="button" @click="moveGoal(t, -1)" :disabled="ind === 0">↑</button>
						<button type="button" @click="moveGoal(t, 1)" :disabled="ind + 1 === goals.length">↓</button>
					</div>
				</div>
			</div>
			<div class="relative" v-for="n in Math.max(Math.floor(runner.goals.max - goals.length), 0)">
				<button type="button" class="stop" disabled>X</button>
				<span>{{ $tr("None") }}</span>
			</div>
		</div>
		<div class="section">
			<header>{{ $tr("Hobbies (") }}{{ hobbies.length }}/{{ runner.hobbies.max }})</header>
			<div v-if="hobbies.length === 0 && runner.hobbies.max < 1" class="note-text">{{ $tr("None") }}</div>
			<div v-else>
				<div v-for="(t, ind) in hobbies" :key="'p' + ind" class="task-info">
					<button type="button" class="stop" @click="removePursuit(t)">X</button>
					<span class="task-name">{{ $trName(t, t.name.toTitleCase()) }}</span>
					<button
						type="button"
						v-if="runner.goals.max > 0"
						:class="['mark', 'goal', goals.includes(runner.baseTask(t)) ? 'current' : '']"
						@mouseenter.capture.stop="itemOver($event, TO_GOALS_TIP)"
						@click="removePursuit(t) + runner.toggleGoal(t)">
						{{ $tr("Goal") }}
					</button>
					<div v-if="hobbies.length > 1">
						<button type="button" @click="movePursuit(t, -1)" :disabled="ind === 0">↑</button>
						<button type="button" @click="movePursuit(t, 1)" :disabled="ind + 1 === hobbies.length">
							↓
						</button>
					</div>
				</div>
			</div>
			<div class="relative" v-for="n in Math.max(Math.floor(runner.hobbies.max - hobbies.length), 0)">
				<button type="button" class="stop" disabled>X</button>
				<span>{{ $tr("None") }}</span>
			</div>
		</div>

		<div class="section" :key="'w' + waitKey">
			<header>{{ $tr("Waiting/Blocked (") }}{{ waiting.length }}/{{ runner.max + 5 }})</header>
			<div v-if="waiting.length === 0" class="note-text">{{ $tr("None") }}</div>
			<div v-else>
				<div v-for="(t, ind) in [...waiting].reverse()" :key="'w' + ind" class="task-info">
					<button type="button" class="stop" @click="removeWait(t)">X</button>
					<span class="task-name">{{ $trName(t, t.name.toTitleCase()) }}</span>
					<!-- note: indices are reversed. Move amount reversed. -->
					<button
						type="button"
						v-if="runner.canPursuit(t)"
						:class="['mark', 'pursuit', hobbies.includes(runner.baseTask(t)) ? 'current' : '']"
						:aria-pressed="hobbies.includes(runner.baseTask(t))"
						@mouseenter.capture.stop="itemOver($event, HOBBY_TIP)"
						@click="runner.togglePursuit(t)">
						{{ $tr("Hobby") }}
					</button>
					<button
						type="button"
						v-if="runner.canGoal(t)"
						:class="['mark', 'goal', goals.includes(runner.baseTask(t)) ? 'current' : '']"
						:aria-pressed="goals.includes(runner.baseTask(t))"
						@mouseenter.capture.stop="itemOver($event, GOAL_TIP)"
						@click="runner.toggleGoal(t)">
						{{ $tr("Goal") }}
					</button>
					<div v-if="waiting.length > 1">
						<button type="button" @click="moveWaiting(t, 1)" :disabled="ind === 0">↑</button>
						<button type="button" @click="moveWaiting(t, -1)" :disabled="ind + 1 === waiting.length">
							↓
						</button>
					</div>
				</div>
			</div>
		</div>
	</div>
</template>

<style scoped>
div.activities {
	min-width: min(28rem, calc(100vw - 1rem));
	width: fit-content;
	padding-top: 1em;
	padding: 1.5em;
	max-height: 90vh;
	overflow-y: auto;
}

div.section {
	margin-top: 1em;
	min-width: 100%;
}

div.task-info {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	width: 90%;
	margin: var(--sm-gap) 0;
}

button.stop {
	margin: 0 var(--sm-gap);
}

span.task-name {
	flex: 1 1 9em;
	min-width: 0;
	overflow-wrap: break-word;
}

.mark {
	flex: 0 0 auto;
	font-size: 0.8em;
}

@media (max-width: 800px), (hover: none) {
	.mark {
		min-width: 44px;
		min-height: 44px;
	}
}

div.section header {
	border-bottom: 1px solid var(--separator-color);
	margin-bottom: var(--sm-gap);
}
</style>
