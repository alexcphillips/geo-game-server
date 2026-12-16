import type { Armor } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "broodsilk-cloak",
    name: "Broodsilk Cloak",
    rarity: "rare",
    icon: "cape",
    description: "Woven from a broodmother's silk. Whatever bites it regrets it.",
    slot: "cloak",
    modifiers: [
        { stat: "defense", kind: "flat", value: 2 },
        { stat: "speed", kind: "flat", value: 1 },
    ],
    skills: [{ skill: "slayer", level: 2 }],
    effectText: ["Each hit you take Poisons the attacker"],
    effects: [
        {
            id: "broodsilk-cloak.venom",
            trigger: { event: "attacked", as: "target" },
            actions: [{ type: "applyStatus", to: "actor", status: "poisoned" }],
        },
    ],
} satisfies Armor;
