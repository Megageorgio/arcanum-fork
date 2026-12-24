<script>
import Dot from "@/ui/items/dot-info.vue";
import InfoBlock from "@/ui/items/info-block.vue";
import DamageMixin from "@/ui/items/damageMixin.js";
import game from "@/game";
import Summon from "@/ui/items/summon.vue";
import RecoveryMixin from "@/ui/items/healingMixin.js";
import { DefaultToMaxCombatants, MaxCombatants } from "@/values/combatVars";
import { TYP_PCT } from "@/values/consts";
import { precise } from "@/util/format.js";

export default {
	props: ["item", "atk", "target", "attacktype", "hideDmg"],
	name: "attack",
	mixins: [DamageMixin(), RecoveryMixin()],
	components: {
		dot: Dot,
		info: InfoBlock,
		Summon,
	},
	methods: {
		precise,
		calcAffected(condition, strict, all, afflicted, targetstr = "", conditiontext = null) {
			// Strict Targeting
			targetstr += ", " + (strict ? "only targeting " : "prioritizing ");

			// Affected / Non-affected targeting
			targetstr += "those " + (!afflicted ? "not " : "") + "affected by ";

			if (condition.length > 1) {
				// Any / All targeting
				if (!all !== !afflicted) targetstr += "any of ";
				else if (all) targetstr += "all of ";
				else targetstr += "at least one of ";
			}

			// Targets
			if (conditiontext) {
				targetstr += conditiontext;
			} else
				targetstr += condition
					.filter(target => target)
					.map(target =>
						(
							game.getData(target)?.name ||
							(target === this.attack.id && this.attack.name) ||
							target
						).toTitleCase(),
					)
					.join(", ");

			return targetstr;
		},
		tagNames(t) {
			if (Array.isArray(t)) return t.map(this.tagNames, this);
			if (typeof t === "string" && t.substring(0, 2) === "t_") return t.slice(2).toTitleCase();
			return t.toTitleCase();
		},
	},
	computed: {
		percent() {
			return this.attack[TYP_PCT];
		},
		attack() {
			if (this.attacktype) return this.item[this.attacktype];
			return this.atk || this.item.attack;
		},
		damage() {
			return this.getDamage(this.attack, this.hideDmg);
		},
		healing() {
			return this.getRecovery(this.attack, "healing", this.hideDmg);
		},
		restore() {
			return this.getRecovery(this.attack, "restore", this.hideDmg);
		},
		hitBonus() {
			return this.attack.tohit || 0;
		},
		leech() {
			return this.attack.leech * 100 + "%";
		},
		bonus() {
			let bonus = this.attack.bonus;
			if (!bonus || bonus.valueOf() == 0) return 0;

			if (bonus > 0) return " (+" + bonus + ")";
			else return " (" + bonus + ")";
		},
		itemtype() {
			return this.item.type?.toString() || "untyped";
		},
		cureeffects() {
			const count = this.attack.cure.count == 999 ? "♾️" : this.attack.cure.count;
			const word = count > 1 || count == "♾️" ? " instances of " : " instance of ";
			let curestring = `Cures up to ${count} ${word}`;
			let curestate = this.attack.cure.dottype;
			if (!Array.isArray(curestate)) curestate = [curestate];
			for (let o of curestate) {
				curestring += (game.getData(o)?.name ?? o).toTitleCase() + ", ";
			}
			curestring = curestring.slice(0, -2); //remove trailing ", "

			return curestring;
		},
		calcTarget() {
			let targetstring = this.attack.targetstring || this.target || this.attack.targets || "enemy";
			targetstring = targetstring.toTitleCase();
			if (this.attack.targetspec) {
				let targetspec = this.attack.targetspec;
				if (targetspec.affectedby)
					targetstring = this.calcAffected(
						targetspec.affectedby.condition,
						targetspec.affectedby.strict,
						targetspec.affectedby.all,
						true,
						targetstring,
						targetspec.affectedby.conditiontext,
					);
				if (targetspec.notaffectedby)
					targetstring = this.calcAffected(
						targetspec.notaffectedby.condition,
						targetspec.notaffectedby.strict,
						targetspec.notaffectedby.all,
						false,
						targetstring,
						targetspec.notaffectedby.conditiontext,
					);

				if (targetspec.stat) {
					let targetstat = game.getData(targetspec.stat).name.toTitleCase();
					targetstring +=
						" with " +
						(targetspec.highest ? "highest " : "lowest ") +
						targetstat +
						(targetspec.usepercentage ? " percentage" : "");
				}
			}
			return targetstring;
		},
		shortTarget() {
			let targetstring = this.attack.targetstring || this.target || "enemy";
			targetstring = targetstring.toTitleCase();
			return targetstring;
		},
		maxTargets() {
			let maxTargets = !this.attack.maxTargets
				? this.attack.targets & DefaultToMaxCombatants
					? MaxCombatants * 2
					: 1
				: this.attack.maxTargets.valueOf();

			if (maxTargets == 1) return "";
			if (maxTargets == 999 || maxTargets == MaxCombatants * 2) return " (♾️)";
			return " (" + maxTargets + ")";
		},
		potencyPrimary() {
			if (!this.attack?.potencies) return "";
			let potencystring = "";
			for (let a of this.attack.potencies) {
				if (potencystring != "") potencystring = potencystring.concat(", ");
				potencystring = potencystring.concat(game.state.getData(a).name.replace(" Potency", ""));
			}

			return potencystring;
		},
		potencySecondary() {
			if (!this.attack?.secondaryPotencies) return "";
			let potencystring = "";
			for (let a of this.attack.secondaryPotencies) {
				if (potencystring != "") potencystring = potencystring.concat(", ");
				potencystring = potencystring.concat(game.state.getData(a).name.replace(" Potency", ""));
			}
			return potencystring;
		},
		only() {
			let onlystring = "";
			for (let o of this.attack.only) {
				if (onlystring != "") onlystring = onlystring.concat(", ");
				onlystring = onlystring.concat(game.getData(o)?.name.toTitleCase() || o.toTitleCase());
			}

			return onlystring;
		},
	},
};
</script>

<template>
	<div class="attack">
		<div v-if="Array.isArray(attack)">
			<div v-for="(attackunit, idx) in attack" :key="'atk-' + idx">
				<div v-if="idx !== 0" class="info-sect"></div>
				<attack :item="item" :hideDmg="this.hideDmg" :atk="attackunit" />
			</div>
		</div>
		<div v-else>
			<div v-if="percent">
				<div>{{ $tr("Chance to perform:") }} {{ percent }}</div>
			</div>
			<div
				v-if="
					damage ||
					attack.hits ||
					attack.dot ||
					attack.result ||
					attack.acquire ||
					attack.summon ||
					attack.healing ||
					attack.restore ||
					attack.cure
				">
				<div v-if="attack.name && attack.name !== item.name">
					<span>{{ $tr("Name:") }} </span><span>{{ $trName(attack, attack.name.toString().toTitleCase()) }}</span>
				</div>
				<div v-if="attack.damagedesc && this.hideDmg">{{ $tr(attack.damagedesc) }}</div>
				<div v-if="damage">
					<div v-if="!this.hideDmg" class="damage">
						{{ $tr("Est. damage:") }} {{ damage }}<span v-if="bonus">{{ bonus }}</span>
					</div>
					<div v-if="attack.repeathits">{{ $tr("Total hits:") }} {{ attack.repeathits }}</div>
					<div v-if="attack.kind">{{ $tr("Damage Type:") }} {{ $tr(attack.kind.toString().toTitleCase()) }}</div>
					<div v-if="potencyPrimary.length > 0">{{ $tr("Primary Potencies:") }} {{ $trList(potencyPrimary) }}</div>
					<div v-if="potencySecondary.length > 0">{{ $tr("Secondary Potencies:") }} {{ $trList(potencySecondary) }}</div>
					<div v-if="attack.leech">{{ $tr("Returns") }} {{ leech }} {{ $tr("of damage as healing") }}</div>
					<div v-if="attack.nodefense">{{ $tr("Ignores defense") }}</div>
					<div v-if="attack.unreflectable">{{ $tr("Ignores retaliation effects") }}</div>
					<div v-if="hitBonus">{{ $tr("Hit Bonus:") }} {{ precise(hitBonus) }}</div>
				</div>

				<div v-if="healing">
					<div v-if="!this.hideDmg" class="damage">
						{{ $tr("Est. healing:") }} {{ healing }}<span v-if="bonus">{{ bonus }}</span>
					</div>
					<div v-if="potencyPrimary.length > 0">{{ $tr("Primary Potencies:") }} {{ $trList(potencyPrimary) }}</div>
					<div v-if="potencySecondary.length > 0">{{ $tr("Secondary Potencies:") }} {{ $trList(potencySecondary) }}</div>
				</div>

				<div v-if="restore">
					<div v-if="!this.hideDmg" class="damage">
						{{ $tr("Est. restoration:") }} {{ restore }}<span v-if="bonus">{{ bonus }}</span>
					</div>
					<div v-if="potencyPrimary.length > 0">{{ $tr("Primary Potencies:") }} {{ $trList(potencyPrimary) }}</div>
					<div v-if="potencySecondary.length > 0">{{ $tr("Secondary Potencies:") }} {{ $trList(potencySecondary) }}</div>
				</div>

				<div v-if="attack.nododge">{{ $tr("Cannot be dodged") }}</div>
				<div v-if="attack.harmless">{{ $tr("Cannot be dodged") }}</div>
				<div v-if="attack.cure">{{ $trList(cureeffects) }}</div>
				<div v-if="attack.targets || attack.targetspec">{{ $tr("Targets:") }} {{ $tr(calcTarget) }}{{ maxTargets }}</div>
				<div v-if="attack.only">{{ $tr("Only Affects:") }} {{ $trList(only) }}</div>
				<div v-if="attack.summon">
					<div class="info-sect">{{ $tr("Summons:") }}</div>
					<summon :item="item" :smn="attack.summon" class="info-subsubsect" />
				</div>
				<div v-if="attack.result" class="info-sect">{{ $tr("Results:") }}</div>
				<info v-if="attack.result" :info="attack.result" :target="shortTarget" />
				<div v-if="attack.acquire" class="info-sect">{{ $tr("Produces:") }}</div>
				<info v-if="attack.acquire" :info="attack.acquire" :target="shortTarget" />
			</div>

			<div v-if="attack.hits">
				<div v-for="(hit, idx) in attack.hits" :key="'hit-' + idx">
					<div class="info-sect">{{ $tr("Attack hit") }}</div>
					<attack :item="item" :atk="hit" :hideDmg="this.hideDmg" class="info-subsubsect" />
				</div>
			</div>

			<div v-if="attack.dot">
				<div class="info-sect">{{ $tr("Applies") }}</div>
				<dot
					:dot="attack.dot"
					:item="attack"
					:target="attack.targetstring || this.target || 'enemy'"
					class="info-subsubsect" />
			</div>
		</div>
	</div>
</template>
