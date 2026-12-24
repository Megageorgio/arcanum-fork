<script>
import { ItemOut } from "@/ui/popups/itemPopup.vue";

const FOCUSABLE = "button:enabled, input:enabled, select:enabled, a[href]";

/**
 * Window with a question. It stays below warnings, so they can be answered while it is open.
 */
export default {
	props: { title: String, busy: Boolean, wide: Boolean },
	emits: ["close"],
	mounted() {
		// the description under the pointer would cover the window.
		ItemOut();
		this.returnFocus = document.activeElement;
		this.$refs.box.focus({ preventScroll: true });
		document.addEventListener("keydown", this.onKey);
	},
	beforeUnmount() {
		document.removeEventListener("keydown", this.onKey);
	},
	unmounted() {
		if (this.returnFocus?.isConnected) this.returnFocus.focus({ preventScroll: true });
	},
	methods: {
		/**
		 * Game shortcuts must not work behind the window.
		 */
		onKey(e) {
			const box = this.$refs.box;
			const inside = box.contains(e.target);
			// a warning above the window has its own keys.
			if (!inside && e.target !== document.body) return;
			e.stopPropagation();

			if (e.key === "Escape") {
				if (!this.busy) this.$emit("close");
			} else if (e.key === "Tab") {
				const elms = box.querySelectorAll(FOCUSABLE);
				const edge = e.shiftKey ? elms[0] : elms[elms.length - 1];
				if (inside && elms.length && e.target !== edge && !(e.shiftKey && e.target === box)) return;
				e.preventDefault();
				(elms[e.shiftKey ? elms.length - 1 : 0] ?? box).focus();
			}
		},
	},
};
</script>

<template>
	<Teleport to="#vueRoot">
		<div class="backdrop" data-inspect-pass @mousedown.self.prevent>
			<div
				ref="box"
				class="popup box"
				:class="{ wide }"
				role="dialog"
				aria-modal="true"
				:aria-labelledby="elmId('title')"
				:aria-busy="busy"
				tabindex="-1">
				<div class="title" :id="elmId('title')">{{ title }}</div>
				<div class="content"><slot></slot></div>
				<div class="buttons"><slot name="buttons"></slot></div>
			</div>
		</div>
	</Teleport>
</template>

<style scoped>
.backdrop {
	position: fixed;
	inset: 0;
	z-index: var(--md-high);
	display: flex;
	align-items: center;
	justify-content: center;
	background: #0006;
}

div.popup.box {
	position: relative;
	display: flex;
	flex-direction: column;
	width: 28rem;
	min-width: 0;
	min-height: 0;
	max-height: calc(100% - 1rem);
	overflow: hidden;
	outline: none;
}

div.popup.box.wide {
	width: 46rem;
}

.title {
	flex-shrink: 0;
	font-weight: bold;
	padding-bottom: var(--sm-gap);
	border-bottom: 1px solid var(--separator-color);
}

.content {
	flex: 0 1 auto;
	min-height: 0;
	overflow-y: auto;
	overscroll-behavior: contain;
	overflow-wrap: anywhere;
	padding: var(--md-gap) 0;
}

.buttons {
	flex-shrink: 0;
	display: flex;
	flex-flow: row wrap;
	justify-content: flex-end;
	border-top: 1px solid var(--separator-color);
}

.buttons :slotted(button) {
	padding: var(--sm-gap) var(--md-gap);
}

@media (max-width: 800px), (hover: none) {
	.buttons :slotted(button) {
		min-width: 44px;
		min-height: 44px;
	}
}
</style>
