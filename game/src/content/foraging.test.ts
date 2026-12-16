import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT, GAME_CONFIG, checkContent } from "./index";
import type { GameContent } from "./content.types";

describe("foraging content", () => {
    it("every tree has its layers, the default when it sets none", () => {
        for (const tree of Object.values(CONTENT.trees)) {
            assert.ok(tree.layers.heartwood < tree.layers.sapwood, tree.id);
        }
        assert.deepEqual(CONTENT.trees.oak?.layers, GAME_CONFIG.foraging.layers);
    });

    it("every foraging card has rules, and some axe plays it", () => {
        const axes = Object.values(CONTENT.items).flatMap((item) => (item.kind === "equipment" && item.axe ? [item.axe] : []));
        for (const card of Object.values(CONTENT.cards).filter((entry) => entry.skill === "foraging")) {
            const rules = CONTENT.foragingCards[card.id];
            assert.ok(rules, card.id);
            assert.ok(axes.some((axe) => !rules.axeTag || axe.tags.includes(rules.axeTag)), card.id);
        }
    });

    it("reports a foraging card with no forage block, and a tree giving a non-foraging item", () => {
        const { "forage.hack": _hack, ...foragingCards } = CONTENT.foragingCards;
        const oak = CONTENT.trees.oak!;
        const broken: GameContent = {
            ...CONTENT,
            foragingCards,
            trees: { ...CONTENT.trees, oak: { ...oak, logs: { itemId: "carrot", quantity: 1 } } },
        };
        const problems = checkContent(broken, GAME_CONFIG);
        assert.ok(problems.includes('Foraging card "forage.hack" needs a forage block'), problems.join("\n"));
        assert.ok(problems.includes('Tree "oak" uses "carrot", which isn\'t a foraging material'), problems.join("\n"));
    });
});
