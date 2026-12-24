<script>
import Game from "@/game.js";
import { HALT_TASK, STOP_ALL } from "@/events";
import { HOBBIES, GOALS, TASK } from "@/values/consts";
import { GOAL_TIP, HOBBY_TIP } from "@/ui/inspect/marks.js";

export default {
	props: ["runner"],
	created() {
		this.game = Game;
		this.STOP_ALL = STOP_ALL;
		this.TASK = TASK;
		this.GOAL_TIP = GOAL_TIP;
		this.HOBBY_TIP = HOBBY_TIP;
		this.autofocus = false;
	},
	computed: {
		focus() {
			return Game.state.getData("focus");
		},
		restAction() {
			return Game.state.restAction || Game.getData("rest");
		},
		resting() {
			return this.restAction.running || !this.restAction.canRun(this.game);
		},

		hobbies() {
			return Game.state.getData(HOBBIES);
		},
		goals() {
			return Game.state.getData(GOALS);
		},
		activitiesTip() {
			return "Displays your active and waiting tasks in greater detail.";
		},
	},
	data() {
		return {
			highlightAutoFocus: false,
		};
	},
	methods: {
		taskStr(a) {
			return (a.verb ? this.$tr(a.verb) : this.$trName(a, a.name.toTitleCase())) + (a.length ? " " + Math.floor(a.percent()) + "%" : "");
		},
		levelStr(a) {
			return " (" + Math.floor(a.valueOf()) + "/" + Math.floor(a.max.valueOf()) + ")";
		},
		halt(a) {
			this.emit(HALT_TASK, a);
		},
		autofocusSwitch(focusMouseDown) {
			if (focusMouseDown) {
				Game.activeRepeaters.set(this.focus, 0);
				this.autofocus = true;
				this.highlightAutoFocus = false;
			} else if (this.autofocus) {
				Game.activeRepeaters.delete(this.focus);
				this.highlightAutoFocus = false;
				this.autofocus = false;
			} else {
				Game.activeRepeaters.set(this.focus, 0);
				this.autofocus = true;
				this.highlightAutoFocus = true;
			}
		},
	},
};
</script>

<template>
	<div>
		<div class="separate-run">
			<button type="button" class="btn-sm" @click="emit(STOP_ALL)">{{ $tr("Stop All") }}</button>
			<button
				type="button"
				class="btn-sm"
				v-if="!focus.locked"
				@mouseenter.capture.stop="itemOver($event, focus)"
				:disabled="!focus.canUse"
				@mousedown="autofocusSwitch(true)"
				@mouseup="autofocusSwitch(false)"
				@click="emit(TASK, focus)">
				{{ $tr("button.Focus", "Focus") }}
			</button>
			<button
				type="button"
				class="btn-sm"
				v-if="!focus.locked"
				@click="autofocusSwitch(false)"
				id="auto"
				:disabled="!focus.canUse"
				:class="{ highlighted: highlightAutoFocus }">
				{{ $tr("Auto Focus") }}
			</button>
			<button
				type="button"
				class="btnMenu"
				@mouseenter.capture.stop="itemOver($event, activitiesTip)"
				@click="emit('showActivities')"></button>
		</div>

		<div class="running">
			<div class="relative active" v-for="v of runner.actives" :key="v.id">
				<!-- the outer element would hide the descriptions of the buttons inside, so the task has its own -->
				<span class="run-task" @mouseenter.capture.stop="itemOver($event, v)">
					<button type="button" class="stop" @click="halt(v)">&nbsp;X&nbsp;</button>

					<span>{{ taskStr(v) }}</span>
					<span v-if="v.type === 'skill'"> {{ levelStr(v) }}</span>
				</span>

				<button
					type="button"
					v-if="runner.canGoal(v)"
					:class="['mark', 'goal', goals.includes(runner.baseTask(v)) ? 'current' : '']"
					:aria-pressed="goals.includes(runner.baseTask(v))"
					@mouseenter.capture.stop="itemOver($event, GOAL_TIP)"
					@click="runner.toggleGoal(v)">
					{{ $tr("Goal") }}
				</button>
				<button
					type="button"
					v-if="runner.canPursuit(v)"
					:class="['mark', 'pursuit', hobbies.includes(runner.baseTask(v)) ? 'current' : '']"
					:aria-pressed="hobbies.includes(runner.baseTask(v))"
					@mouseenter.capture.stop="itemOver($event, HOBBY_TIP)"
					@click="runner.togglePursuit(v)">
					{{ $tr("Hobby") }}
				</button>
			</div>

			<div class="relative" v-for="n in Math.max(Math.floor(runner.max - runner.actives.length), 0)">
				<button type="button" class="stop" disabled>&nbsp;X&nbsp;</button>
				<span>{{ $tr("Idle") }}</span>
			</div>
		</div>
	</div>
</template>

<style scoped>
.separate-run {
	display: flex;
	flex-flow: row wrap;
	justify-content: space-between;
}

.separate-run .btn-sm {
	flex: 1 1 auto;
}

.compact .separate-run .btn-sm {
	font-size: 0.75em;
}

.running {
	display: flex;
	flex-flow: column nowrap;
}

.running .relative {
	position: relative;
}

.running .active {
	display: flex;
	flex-flow: row wrap;
	align-items: center;
}

.run-task {
	flex: 1 1 9em;
	min-width: 0;
	overflow-wrap: break-word;
}

.mark {
	flex: 0 0 auto;
	font-size: 0.8em;
}

@media (max-width: 800px), (hover: none) {
	.mark,
	.running .stop {
		min-width: 44px;
		min-height: 44px;
	}
}

.highlighted {
	background-color: green;
}
</style>
