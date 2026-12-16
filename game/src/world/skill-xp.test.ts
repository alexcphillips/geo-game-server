import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT } from "../content";
import { modifierRow } from "../content/stat-rows";
import { ownModifiersFrom } from "./modifiers";
import { boostedXp } from "./skill-xp";

const wearing = (...talismans: string[]) => ownModifiersFrom({ worn: [], talismans, pet: undefined });
const never = () => {
    throw new Error("nothing to roll for");
};

describe("skill XP bonuses", () => {
    it("raises only the talisman's own skill", () => {
        assert.equal(boostedXp("fishing", 60, wearing("deep-anchor"), never), 66);
        assert.equal(boostedXp("mining", 60, wearing("deep-anchor"), never), 60);
        assert.equal(boostedXp("fishing", 60, [], never), 60);
    });

    it("raises every skill with Pendant of Ages, added to a skill's own bonus", () => {
        assert.equal(boostedXp("mining", 100, wearing("pendant-of-ages"), never), 105);
        assert.equal(boostedXp("fishing", 100, wearing("pendant-of-ages", "deep-anchor"), never), 115);
    });

    it("counts a duplicate once, and adds different ones", () => {
        assert.equal(boostedXp("slayer", 100, wearing("skull-ring", "skull-ring"), never), 106);
        assert.equal(boostedXp("slayer", 100, wearing("skull-ring", "bone-bead"), never), 108);
    });

    it("rolls the leftover fraction for one more", () => {
        assert.equal(boostedXp("fishing", 25, wearing("deep-anchor"), () => 0.49), 28);
        assert.equal(boostedXp("fishing", 25, wearing("deep-anchor"), () => 0.51), 27);
    });

    it("every talisman that promises XP gives it, and says so on its page", () => {
        const rows = ["pendant-of-ages", "compass-rose", "skull-ring", "lantern-charm", "deep-anchor", "bird-claw", "bone-bead", "scarab-charm"].map((id) => {
            const item = CONTENT.items[id];
            assert.ok(item?.kind === "talisman" && item.modifiers?.length === 1, id);
            const { label, value } = modifierRow(item.modifiers[0]!);
            return `${label} ${value}`;
        });
        assert.deepEqual(rows, [
            "All Skill XP +5%",
            "Curation XP +4%",
            "Slayer XP +6%",
            "Necromancy XP +4%",
            "Fishing XP +10%",
            "Foraging XP +4%",
            "Slayer XP +2%",
            "Archaeology XP +4%",
        ]);
        for (const item of Object.values(CONTENT.items)) assert.ok(!item.effectText?.some((text) => /\bXP \+/.test(text)), `${item.id} only says it`);
    });
});
