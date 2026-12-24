<script>
import { defineAsyncComponent } from "vue";
import { precise } from "@/util/format.js";

export default {
	props: ["item"],
	name: "attack",
	components: {
		gdata: defineAsyncComponent(() => import(/* webpackChunkName: "gdata-ui" */ "./gdata.vue")),
	},
	computed: {},
	methods: {
		precise,
	},
};
</script>

<template>
	<div class="attack">
		<div>{{ $tr("Hit Bonus:") }} {{ precise(item.tohit) || 0 }}</div>
		<div>{{ $tr(item.hands > 1 ? "Two Handed" : "One Handed") }}</div>
		<div>{{ $tr("Kind:") }} {{ $tr(item.kind.toString().toTitleCase()) }}</div>
		<gdata v-if="item.dot" :item="item.dot" />
	</div>
</template>
