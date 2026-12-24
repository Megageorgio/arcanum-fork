import game from "@/game";
import { precise } from "@/util/format";
import { FP, SECONDARY_POTENCY_POWER } from "@/values/consts";
import Char from "@/chars/char";
import { RollOver } from "@/ui/popups/itemPopup.vue";
import Range, { RangeTest } from "@/values/range";
import FValue, { HIGH_ESTIMATE_FLAG, LOW_ESTIMATE_FLAG } from "@/values/rvals/fvalue";
import Monster from "@/items/monster";

export default function DamageMixin(itemProp = "item") {
	return {
		methods: {
			getTarget() {
				const item = this[itemProp];
				if (item.context) {
					return item.context.state.self;
				}
				if (RollOver.item instanceof Char) {
					return RollOver.item;
				}
				if (RollOver.source instanceof Char) {
					return RollOver.source;
				}
				return game.state.player;
			},
			getActor() {
				const item = this[itemProp];
				if (item.source instanceof Char) {
					return item.source;
				}
				if (item.applier instanceof Char) {
					return item.applier;
				}
				if (item.context) {
					return item.context.state.self;
				}
				if (RollOver.item instanceof Char || RollOver.item instanceof Monster) {
					return RollOver.item;
				}
				if (RollOver.source instanceof Char) {
					return RollOver.source;
				}
				return game.state.player;
			},
			getDamage(it, hide = null) {
				if (!it?.damage) return false;
				if (hide) return true;
				return this.getDamageStr(it.damage, it);
			},
			displayDamage(it) {
				return it?.damage && (it.damage instanceof FValue || this.getDamageStr(it.damage, it));
			},
			getDamageStr(dmg, it) {
				let mult = 1;
				let bonus = 0;
				if (!it.showinstanced) {
					mult = this.getDamageMult(it);
					bonus = this.getDamageBonus(it);
				}
				if (typeof dmg === "number") return precise(dmg * mult + bonus);

				if (dmg instanceof FValue) dmg = this.getDummyDamage(dmg);
				let dmgdisp;
				if ((dmg instanceof String || typeof dmg === "string") && RangeTest.test(dmg)) dmg = new Range(dmg);
				if (dmg instanceof Range) {
					dmgdisp = dmg.instantiate();
					dmgdisp.add(bonus);
					dmgdisp.multiply(mult);
				} else {
					dmgdisp = precise(dmg * mult + bonus);
				}
				return dmgdisp.toString();
			},
			getDummyDamage(dmg) {
				const item = this[itemProp];
				let params = {
					[FP.TARGET]: this.getTarget(),
					[FP.ACTOR]: this.getActor(),
					[FP.ITEM]: item,
					[FP.GDATA]: this.getActor().context ? this.getActor().context.state.items : null,
				};
				let minParams = params;
				let maxParams = params;
				if (item.damage instanceof Range) {
					const baseDamage = item.damage;
					minParams = { ...params };
					minParams[FP.ITEM] = { ...item };
					minParams[FP.ITEM].damage = baseDamage.min;
					maxParams = { ...params };
					maxParams[FP.ITEM] = { ...item };
					maxParams[FP.ITEM].damage = baseDamage.max;
				}

				let min = dmg.applyDummy(minParams, LOW_ESTIMATE_FLAG);
				let max = dmg.applyDummy(maxParams, HIGH_ESTIMATE_FLAG);
				return new Range(min, max);
			},
			getDamageMult(it) {
				let Actor = this.getActor();
				if (!Actor.context) return 1;

				let PotencyMult = 1;
				if (it.potencies) {
					for (let p of it.potencies) PotencyMult *= this.getPotencyMult(p, Actor);
				}
				if (it.secondaryPotencies) {
					for (let p of it.secondaryPotencies) PotencyMult *= this.getPotencyMult(p, Actor, true);
				}
				return PotencyMult;
			},
			getPotencyMult(potencyName, actor, secondary) {
				let potency = actor.context.state.getData(potencyName, false, false);
				if (!potency) return 1;
				let mult = potency.damage.getApply({
					[FP.ACTOR]: actor,
					[FP.TARGET]: game.state.player,
					[FP.CONTEXT]: game.state.player.context,
					[FP.ITEM]: potency,
				});
				if (secondary) {
					let power = potency.power ?? SECONDARY_POTENCY_POWER;
					mult = Math.pow(mult, power);
				}
				return mult;
			},
			getDamageBonus(it) {
				let DamageBonus = 0;
				let Actor = this.getActor();
				if (Actor && Actor.getBonus) DamageBonus += Actor.getBonus(it.kind);
				if (it.bonus) DamageBonus += it.bonus;
				return DamageBonus;
			},
		},
	};
}
