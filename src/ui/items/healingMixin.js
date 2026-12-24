import game from "@/game";
import { precise } from "@/util/format";
import { FP, SECONDARY_POTENCY_POWER } from "@/values/consts";
import Char from "@/chars/char";
import { RollOver } from "@/ui/popups/itemPopup.vue";
import Range, { RangeTest } from "@/values/range";
import FValue, { HIGH_ESTIMATE_FLAG, LOW_ESTIMATE_FLAG } from "@/values/rvals/fvalue";
import Monster from "@/items/monster";

export default function RecoveryMixin(itemProp = "item") {
	return {
		methods: {
			getRecovery(it, prop, hide = null) {
				if (!it?.[prop]) return false;
				if (hide) return true;
				return this.getRecoveryStr(it[prop], it);
			},
			displayRecovery(it, prop) {
				return it?.[prop] && (it[prop] instanceof FValue || this.getRecoveryStr(it[prop], it));
			},
			getRecoveryStr(recovery, it) {
				let mult = 1;
				let bonus = 0;
				if (!it.showinstanced) {
					mult = this.getRecoveryMult(it);
					bonus = this.getRecoveryBonus(it);
				}
				if (typeof recovery === "number") return precise(recovery * mult + bonus);

				if (recovery instanceof FValue) {
					let params = {
						[FP.ACTOR]:
							RollOver.item instanceof Char || RollOver.item instanceof Monster
								? RollOver.item
								: RollOver.source instanceof Char
									? RollOver.source
									: game.state.player,
						[FP.ITEM]: this[itemProp],
						[FP.GDATA]: (RollOver.item instanceof Char || RollOver.item instanceof Monster
							? RollOver.item
							: RollOver.source instanceof Char
								? RollOver.source
								: game.state.player
						).context
							? (RollOver.item instanceof Char || RollOver.item instanceof Monster
									? RollOver.item
									: RollOver.source instanceof Char
										? RollOver.source
										: game.state.player
								).context.state.items
							: null,
					};
					let lowResult = recovery.applyDummy(params, LOW_ESTIMATE_FLAG);
					let highResult = recovery.applyDummy(params, HIGH_ESTIMATE_FLAG);
					let range = new Range(lowResult, highResult);
					range.multiply(mult);
					range.add(bonus);
					return precise(range);
				}

				let disp;
				if ((recovery instanceof String || typeof recovery === "string") && RangeTest.test(recovery))
					recovery = new Range(recovery);
				if (recovery instanceof Range) {
					disp = recovery.instantiate();
					disp.add(bonus);
					disp.multiply(mult);
				} else {
					disp = precise(recovery * mult + bonus);
				}
				return disp.toString();
			},
			getRecoveryMult(it) {
				let Actor;
				if (RollOver.item instanceof Char || RollOver.item.type == "monster") {
					Actor = RollOver.item;
				} else if (RollOver.source instanceof Char) {
					Actor = RollOver.source;
				} else Actor = game.state.player;
				if (!Actor.context) {
					return 1;
				}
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
			getRecoveryBonus(it) {
				let HealingBonus = 0;
				let Actor;
				if (RollOver.item instanceof Char || RollOver.item.type == "monster") {
					Actor = RollOver.item;
				} else if (RollOver.source instanceof Char) {
					Actor = RollOver.source;
				} else Actor = game.state.player;
				if (Actor && Actor.getBonus) HealingBonus += Actor.getBonus(it.kind);
				if (it.bonus) HealingBonus += it.bonus;
				return HealingBonus;
			},
		},
	};
}
