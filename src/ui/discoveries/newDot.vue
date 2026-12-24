<script>
import { Discoveries, seen } from "./store.js";

/** How long the mark has to be on the screen to count as noticed, in milliseconds. */
const NOTICE_TIME = 1000;

/**
 * Mark of something new. With an id it belongs to an entry: once it has been on the screen,
 * it stays until the list is closed and does not come back the next time.
 */
export default {
	props: { id: String },
	mounted() {
		if (!this.id || typeof IntersectionObserver === "undefined") return;
		this.pid = Discoveries.pid;
		this.observer = new IntersectionObserver(entries => {
			clearTimeout(this.timer);
			if (!entries.at(-1).isIntersecting) return;
			this.timer = setTimeout(() => {
				this.noticed = true;
				this.observer.disconnect();
			}, NOTICE_TIME);
		});
		this.observer.observe(this.$el);
	},
	beforeUnmount() {
		clearTimeout(this.timer);
		this.observer?.disconnect();
		if (this.noticed) seen(this.id, this.pid);
	},
};
</script>

<template>
	<span class="new-dot" role="img" :aria-label="$tr('New')"></span>
</template>

<style scoped>
.new-dot {
	display: inline-block;
	flex: none;
	width: 0.45rem;
	height: 0.45rem;
	margin-left: 0.35rem;
	border-radius: 50%;
	background-color: var(--button-text-color);
	vertical-align: middle;
}

/* in the free space to the left of a name, which has to be positioned: the text does not move */
.before {
	position: absolute;
	top: 50%;
	left: -0.7rem;
	margin: 0;
	transform: translateY(-50%);
}
</style>
