<script>
import { TICK_TIME } from "@/game";
import settings from "@/modules/settings";

export default {
	props: ["value", "max", "label", "hideStats", "type", "color", "revbar", "smallbar", "background"],
	data() {
		return { delta: undefined };
	},
	emits: ["mouseenter"],
	watch: {
		value(newVal, oldVal) {
			if (typeof oldVal === "number") this.delta = Math.abs((newVal - oldVal) / this.max);
		},
	},

	computed: {
		style() {
			const smooth = settings.get("smoothBars");
			let s = "width:" + this.width + "%";
			if (this.color) s += ";background:" + this.color;
			if (typeof this.delta === "number" && smooth) {
				s += `;transition: width `;
				s += TICK_TIME * 2;
				s += "ms ease-out";
			}

			return s;
		},

		width() {
			const val = this.revbar
				? 100 - Math.floor(100 * (this.value / this.max))
				: Math.floor(100 * (this.value / this.max));
			if (val > 100) return 100;
			return val < 0 ? 0 : val;
		},
		shownValue() {
			return !this.smallbar ? this.value.toFixed(1) + "/" + this.max.toFixed(1) : "";
		},
		/** The longest text of the bar. Its size is reserved, so that a growing value does not move anything. */
		longestValue() {
			const value = this.value.toFixed(1);
			const max = this.max.toFixed(1);
			return [value.length > max.length ? value : max, max];
		},
		barStyle() {
			const props = [];
			if (this.background) props.push("background: " + this.background);
			if (this.label && this.smallbar) props.push("top: 0.3rem");
			return props.join(";");
		},
	},
};
</script>

<template>
	<div :class="[this.smallbar ? 'small' : '', 'container']" @mouseenter.capture="this.$emit('mouseenter', $event)">
		<label v-if="label" :for="elmId('bar')">{{ $tr(label) }}&nbsp;</label>
		<div class="bar" :id="elmId('bar')" :style="barStyle">
			<div :class="['barfill', type]" :style="style"></div>
			<template v-if="!hideStats && shownValue">
				<span class="bar-size" aria-hidden="true">{{ longestValue[0] }}/<wbr />{{ longestValue[1] }}</span>
				<span class="bar-text">{{ value.toFixed(1) }}/<wbr />{{ max.toFixed(1) }}</span>
			</template>
		</div>
	</div>
</template>

<style scoped>
.container {
	display: flex;
	height: 100%;
	width: 100%;
}

.barfill {
	position: absolute;
	top: 0;
	left: 0;
	/* also when there is no maximum: the width in the style is not valid then */
	width: 100%;
	height: 100%;
	padding: 0;
	margin: 0;
}

.bar-text {
	color: var(--progbar-text-color);
	max-width: calc(100% - var(--tiny-gap));
	box-sizing: border-box;
}

.container .bar .bar-text {
	padding-left: 0.25em;
}

/* same box as the text above it: numbers which don't fit in one line make the bar higher */
.bar-size {
	display: block;
	visibility: hidden;
	font-size: 1rem;
	line-height: 1.1em;
	font-variant-numeric: tabular-nums;
	padding: 0 calc(0.5em + var(--tiny-gap)) 0 0.25em;
}

.compact .bar-size {
	font-size: 0.7rem;
}

.bar {
	display: inline-block;
	overflow: hidden;
	padding: 0;
	height: auto;
	min-height: 1.5rem;
	width: -webkit-fill-available;
	width: -moz-available;
	border-radius: var(--lg-radius);
	/* the numbers must not widen the panel around the bar */
	contain: inline-size;
	/* as high as its numbers, not as the place around it */
	align-self: flex-start;
}

.compact .bar {
	height: auto;
}

.lightmode .bar {
	background: #6669;
}

.darkmode .bar {
	background: #3339;
}

.small .bar {
	display: inline-block;
	background: #333;
	overflow: hidden;
	padding: 0;
	min-height: 0.6rem;
	max-height: 0.6rem;
	width: 33%;
}
</style>
