<script>
import { Discoveries, hasNew, visit } from "@/ui/discoveries/store.js";
import NewDot from "@/ui/discoveries/newDot.vue";

export default {
	emits: ["update:modelValue"],
	props: ["modelValue", "items", "popups"],
	components: { "new-dot": NewDot },

	// not earlier: an immediate watcher runs at once, and following a path needs the element.
	mounted() {
		const now = { immediate: true, flush: "post" };
		// what appears in the open tab is not news for the tab.
		this.$watch(
			() => hasNew(this.itemId(this.modelValue)) && this.itemId(this.modelValue),
			tab => tab && visit(tab),
			now,
		);
		// the next tab on the way to an item from the log.
		this.$watch(
			() => this.items?.find(it => this.itemId(it) === Discoveries.path[0]),
			it => it && this.follow(it),
			now,
		);
	},

	methods: {
		itemTitle(it) {
			if (it instanceof Object) {
				return it.name || it.desc || it.id;
			}
			return it;
		},

		itemId(it) {
			if (it instanceof Object) {
				return it.id;
			}
			return it;
		},

		hasNew(it) {
			return hasNew(this.itemId(it));
		},

		follow(it) {
			Discoveries.path = Discoveries.path.slice(1);
			if (it !== this.modelValue) this.setActive(it);
			// on narrow screens the log is far below the section.
			this.$el.closest(".game-main")?.scrollTo({ top: 0 });
		},

		/** Tab pressed by the player. */
		pick(it) {
			Discoveries.path = [];
			this.setActive(it);
		},

		setActive(it) {
			this.$emit("update:modelValue", it);
			//this.$emit( 'changed', it );
		},
	},
};
</script>

<template>
	<div class="menu">
		<div class="menu-items">
			<div class="menu-item" role="tab" v-for="it in items" :key="it.id">
				<span
					v-if="it != modelValue"
					@click="pick(it)"
					:key="itemTitle(it)"
					@mouseenter.capture.stop="popups ? itemOver($event, it) : null">
					<u> {{ $trName(it, itemTitle(it)) }} </u>
					<new-dot v-if="hasNew(it)" class="tab-dot" />
				</span>
				<span v-else :key="'selected' + itemTitle(it)"> {{ $trName(it, itemTitle(it)) }} </span>
			</div>
		</div>

		<!-- NOTE: slot css-class ignored -->
		<span class="menu-content">
			<slot :name="itemId(modelValue)"></slot>
		</span>
	</div>
</template>

<style scoped>
.menu-item > span {
	position: relative;
}

/* beside the name, so that the tabs do not move */
.tab-dot {
	position: absolute;
	top: 0;
	right: -0.5rem;
	margin: 0;
}

.menu-items .menu-item {
	color: #000;
}

body.darkmode .menu-items .menu-item {
	color: #fff;
}

.menu-items .menu-item u {
	color: #999;
}

.menu-items .menu-item:hover,
.menu-items .menu-item u:hover {
	color: #33f;
}
</style>
