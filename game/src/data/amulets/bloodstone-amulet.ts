import type { Amulet } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "bloodstone-amulet",
    name: "Bloodstone Amulet",
    rarity: "epic",
    icon: "heart-necklace",
    description: "Warm against the chest, and warmer after a kill.",
    effectText: [
        "Heals 8 when you land a killing blow"
    ],
    effects: [
        {
            id: "bloodstone-amulet.feast",
            trigger: {
                event: "defeated",
                as: "actor"
            },
            actions: [
                {
                    type: "heal",
                    to: "self",
                    amount: 8
                }
            ]
        }
    ]
} satisfies Amulet;
