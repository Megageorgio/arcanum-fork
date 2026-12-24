<script>
import Zone from "@/ui/siege/zone.vue";
import { precise } from "@/util/format";
import { DIFFICULTY_ID } from "@/siege/siege";
import DotView from "@/ui/items/dotView.vue";
import Menu from "@/ui/components/menu.vue";
import Settings from "@/modules/settings";
import Furniture from "@/ui/sections/furniture.vue";

//import { defineAsyncComponent } from "vue";

const INFRASTRUCTURE_TAG = "t_infrastructure";

export default {
	props: ["state"],
	components: {
		zone: Zone,
		dots: DotView,
		"vue-menu": Menu,
		furniture: Furniture,
	},
	data() {
		return {
			_domainTab: null,
			furnitureFilter: furn => furn.hasTag?.(INFRASTRUCTURE_TAG),
		};
	},
	computed: {
		zones() {
			return this.state.siege.zones;
		},
		dangerObject() {
			return this.state.siege.state.getData(DIFFICULTY_ID);
		},
		dangerValue() {
			return this.dangerObject.current;
		},
		heatMap() {
			const arr = [];
			const bodies = this.state.siege.bodies;
			{
				const heat = {
					zone: { name: "Domain" },
					size: 1,
					obstacle: "loot",
					invaders: [],
					bodies: [],
				};
				for (let body of bodies.filter(b => b.zone == "domain")) {
					const invader = body.invader;
					invader.dummyProgress ??= Math.random() * 0.8 + 0.2;
					heat.bodies.push({ invader, pos: invader.dummyProgress * 100 });
				}
				arr.push({ subheats: [heat], size: 1 });
			}
			for (let i = 0; i < this.zones.length; i++) {
				const zone = this.zones[i];
				const heats = this.heatsFromZone(zone);
				if (heats) arr.push(heats);
			}
			return arr.flat();
		},
		siegeDots() {
			return this.state.player.dots.filter(dot => dot.siege);
		},
		domainMenuItems() {
			return ["Infrastructure", "Zones"];
		},
		domainTab: {
			get() {
				if (!this._domainTab) this.domainTab = Settings.get("domainTab") ?? "Infrastructure";
				return this._domainTab;
			},
			set(v) {
				this._domainTab = v;
				if (v) Settings.set("domainTab", v);
			},
		},
		infrastructureList() {
			return this.state.filterItems(it => it.hasTag?.(INFRASTRUCTURE_TAG));
		},
	},
	methods: {
		precise,
		invaderHeatStyle(invader) {
			return {
				top: invader.invader.hasTag("t_invader_flying") ? "25%" : "75%",
				right: invader.pos + "%",
			};
		},
		heatsFromZone(zone, isSubZone = false) {
			if (zone.type === "zoneGroup") {
				const heat = {
					subheats: zone.activeZones.map(subZone => this.heatsFromZone(subZone, true)).flat(),
					group: zone,
					size: 0,
				};
				for (let subheat of heat.subheats) heat.size += subheat.size;
				return heat;
			}
			if (zone.length <= 0) return null;
			const heat = {
				zone: zone,
				size: zone.length,
				obstacle: zone.obstacle,
				invaders: [],
				bodies: [],
			};
			for (let invader of heat.zone.invaders) {
				let position = Math.min(invader.progress, heat.size);
				heat.invaders.push({ invader, pos: Math.min((position / heat.size) * 100, 100) });
			}
			for (let body of this.state.siege.bodies.filter(b => b.zone == heat.zone)) {
				const invader = body.invader;
				let position = invader.progress;
				heat.bodies.push({ invader, pos: Math.min((position / heat.size) * 100, 100) });
			}
			if (isSubZone) return heat;
			return { subheats: [heat], size: heat.size };
		},
	},
};
</script>
<template>
	<div class="domain">
		<div v-if="zones.length == 0">
			<span>{{ $tr("No Zones Yet - please report seeing this message in the Discord") }}</span>
		</div>
		<div v-else>
			<div style="margin: 5px">
				<div style="text-align: center">{{ $tr("Siege Overview") }}</div>
				<div class="heat-flex">
					<div v-for="heat in heatMap" class="heat-zone" :style="{ flexGrow: heat.size }">
						<div
							class="heat-zone-name"
							style="height: 33%"
							@mouseenter.capture.stop="heat.group ? itemOver($event, heat.group) : null">
							{{ $trName(heat.group, heat.group?.name.toTitleCase()) }}
						</div>

						<div class="heat-flex">
							<div v-for="subheat in heat.subheats" :style="{ flexGrow: subheat.size }" class="heat-zone">
								<div
									class="heat-zone-name"
									@mouseenter.capture.stop="subheat.zone?.id ? itemOver($event, subheat.zone) : null">
									{{ $trName(subheat.zone, subheat.zone.name.toTitleCase()) }}
								</div>
								<div class="heat-flex">
									<div
										class="heat-element"
										:class="subheat.obstacle"
										:style="{ flexGrow: subheat.size }">
										<div style="text-align: center">{{ $tr(subheat.obstacle.toTitleCase()) }}</div>
									</div>
									<div
										v-for="body in subheat.bodies"
										class="heat-invader"
										:style="invaderHeatStyle(body)"
										@mouseenter.capture.stop="itemOver($event, body.invader)">
										<div style="text-align: center; color: #666a">⯁</div>
									</div>
									<div
										v-for="invader in subheat.invaders"
										class="heat-invader"
										:style="invaderHeatStyle(invader)"
										@mouseenter.capture.stop="itemOver($event, invader.invader)">
										<div style="text-align: center; color: #c22a">⯁</div>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>
			<div class="domain-header">
				<div v-if="dangerValue > 0">
					<span class="spawn-timer">{{ $tr("Time to next spawn:") }} {{ precise(state.siege.timeRemaining, 1) }} {{ $tr("s") }}</span>
					<br />
					<span>{{ $tr("Danger Level:") }} {{ dangerValue }}</span>
				</div>
				<div v-else>
					<span>{{ $tr("For now, you are safe.") }}</span>
				</div>
				<dots v-if="siegeDots.length" :dots="siegeDots" />
			</div>
			<vue-menu :items="domainMenuItems" v-model="domainTab">
				<template #Infrastructure>
					<furniture :furnitureFilter="furnitureFilter" />
				</template>
				<template #Zones>
					<div v-for="zone of zones">
						<hr />
						<zone :zone="zone" />
					</div>
				</template>
			</vue-menu>
		</div>
	</div>
</template>

<style scoped>
.domain {
	height: 100%;
	overflow-y: auto;
	scrollbar-gutter: stable;
}
.domain-header {
	text-align: start;
	margin: var(--sm-gap);
}

.heat-flex {
	display: flex;
	flex-direction: row;
}

.heat-zone {
	position: relative;
}

.heat-zone-name {
	text-align: center;
	border: dotted 1px #8888;
	border-bottom: none;
}

.heat-element {
	border: solid 1px #8888;
}

.heat-element.travel {
	background-color: #22c4;
}

.heat-element.battle {
	background-color: #c224;
}

.heat-element.loot {
	background-color: #cc24;
}

.heat-invader {
	position: absolute;

	margin-right: -7px;
	width: 14px;
}
</style>
