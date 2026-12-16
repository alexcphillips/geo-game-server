import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT } from "../content";
import { BattleRuleError, createBattle, currentActor, eatFood, playCard } from "../engine/battle";
import type { BattleState } from "../engine/engine.types";
import { statOf } from "../engine/stats";
import { enemyCombatant, playerCombatant, type PlayerLoadout } from "./combatants";

/** Mining gear, quick food, camp meals and the boss burn limit, against the real content. */

const start = (loadout: Partial<PlayerLoadout>, enemyId = "spider", isBoss = false, seed = 1) => {
    const you = playerCombatant(
        { name: "You", equipment: [], talismans: [], hand: [{ instanceId: "c", cardId: "slash", chargesLeft: 99 }], ...loadout },
        CONTENT,
    );
    return createBattle([you, enemyCombatant(enemyId, 0, CONTENT, isBoss)], seed, CONTENT);
};
/** A fight stopped on the player's turn, then changed by hand. */
const stage = (loadout: Partial<PlayerLoadout>, change: (you: BattleState["combatants"][0], foe: BattleState["combatants"][0]) => void, enemyId?: string, isBoss?: boolean) => {
    const { state } = start(loadout, enemyId, isBoss);
    assert.equal(currentActor(state)?.side, "player");
    change(state.combatants[0]!, state.combatants[1]!);
    return state;
};
const slash = (state: BattleState) => playCard(state, CONTENT, { cardInstanceId: "c" });
const hitOn = (result: ReturnType<typeof slash>, target: string) => {
    const entry = result.log.find((e) => e.type === "damage" && e.target === target);
    assert.ok(entry?.type === "damage");
    return entry;
};
/** No crits; hits are the plain figure. */
const noCrit = (c: BattleState["combatants"][0]) => void (c.baseStats = { ...c.baseStats, critChance: 0 });
const alwaysCrit = (c: BattleState["combatants"][0]) => void (c.baseStats = { ...c.baseStats, critChance: 1 });
const sturdy = (c: BattleState["combatants"][0], health = 500) => {
    c.baseStats = { ...c.baseStats, maxHealth: 500 };
    c.health = health;
};

describe("mining gear", () => {
    it("Ruby Edge hits harder only at half health or below", () => {
        const full = hitOn(slash(stage({ equipment: ["ruby-edge"] }, (you, foe) => (noCrit(you), sturdy(foe)))), "enemy:0");
        const half = hitOn(slash(stage({ equipment: ["ruby-edge"] }, (you, foe) => (noCrit(you), sturdy(foe, 250)))), "enemy:0");
        assert.equal(full.amount, 11);
        assert.equal(half.amount, 14);
    });

    it("Coal-Dusted Wraps burn on a crit, and not without one", () => {
        const gear = { equipment: ["bronze-dagger", "coal-dusted-wraps"] };
        const burned = (result: ReturnType<typeof slash>) => result.log.some((e) => e.type === "statusApplied" && e.statusId === "burning");
        assert.ok(burned(slash(stage(gear, (you, foe) => (alwaysCrit(you), sturdy(foe))))));
        assert.ok(!burned(slash(stage(gear, (you, foe) => (noCrit(you), sturdy(foe))))));
    });

    it("Bloodstone Amulet heals on the killing blow that ends the fight", () => {
        const { state } = slash(stage({ equipment: ["bronze-dagger", "bloodstone-amulet"] }, (you, foe) => ((you.health = 50), (foe.health = 1))));
        assert.equal(state.outcome, "victory");
        assert.equal(state.combatants[0]!.health, 58);
    });

    it("Gambler's Band trades health for crits, and the buckler counters", () => {
        const you = start({ equipment: ["gamblers-band", "spiked-buckler"] }).state.combatants[0]!;
        assert.equal(statOf(you, "maxHealth", CONTENT), 85);
        assert.ok(Math.abs(statOf(you, "critChance", CONTENT) - 0.2) < 1e-9);
        assert.ok(Math.abs(statOf(you, "counterChance", CONTENT) - 0.2) < 1e-9);
    });

    it("only a sword plays Quick Slash", () => {
        const play = (weapon: string) => slash(stage({ equipment: [weapon], hand: [{ instanceId: "c", cardId: "quick-slash", chargesLeft: 9 }] }, () => {}));
        assert.throws(() => play("bronze-dagger"), BattleRuleError);
        assert.doesNotThrow(() => play("iron-sword"));
    });
});

describe("food", () => {
    const lunchbox = [{ slot: 0, foodId: "melon-slice", quantity: 5 }, { slot: 1, foodId: "bread", quantity: 5 }];

    it("a Melon Slice keeps the turn, once a turn", () => {
        const state = stage({ lunchbox }, (you) => (you.health = 40));
        const bite = eatFood(state, CONTENT, { slot: 0 });
        assert.equal(bite.state.combatants[0]!.health, 48);
        assert.equal(currentActor(bite.state)?.side, "player");
        assert.ok(!bite.log.some((e) => e.type === "enemyMove"));
        assert.throws(() => eatFood(bite.state, CONTENT, { slot: 0 }), BattleRuleError);
        // Bread still eats as a turn, and the next turn allows another bite.
        const bread = eatFood(bite.state, CONTENT, { slot: 1 });
        assert.ok(bread.log.some((e) => e.type === "enemyMove"));
        assert.doesNotThrow(() => eatFood(bread.state, CONTENT, { slot: 0 }));
    });

    it("a camp meal counts like gear", () => {
        assert.equal(start({ meal: "pumpkin-soup" }).log.some((e) => e.type === "barrier" && e.amount === 10), true);
        const you = start({ meal: "spicy-ramen", equipment: ["bronze-dagger"] }).state.combatants[0]!;
        assert.ok(Math.abs(statOf(you, "attack", CONTENT) - 7.2) < 1e-9);
    });
});

describe("Burning on bosses", () => {
    /** Damage of the first burn tick on an enemy with 500 max health and 5 stacks. */
    const tick = (isBoss: boolean) => {
        const result = slash(
            stage({ equipment: ["bronze-dagger"] }, (you, foe) => {
                sturdy(you);
                sturdy(foe);
                foe.statuses = [{ statusId: "burning", stacks: 5, turnsLeft: 3 }];
            }, "spider", isBoss),
        );
        const burn = result.log.find((e) => e.type === "damage" && e.source === "enemy:0" && e.target === "enemy:0");
        assert.ok(burn?.type === "damage");
        return burn.amount;
    };

    it("takes 1% a stack from a dungeon boss, 3% from anything else", () => {
        assert.equal(tick(false), 75);
        assert.equal(tick(true), 25);
    });
});
