import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. A mining meal: it counts only underground.
export default {
    id: "miners-pasty",
    name: "Miner's Pasty",
    rarity: "uncommon",
    sellValue: 7,
    icon: "pie-slice",
    description: "Folded thick at one end to hold with dirty hands. Stays warm half a shift.",
    effectText: ["Lamp light +40", "Pack capacity +10", "Mining only"],
    tags: ["hearty"],
    meal: {
        activity: "mining",
        lasts: 3,
        modifiers: [
            { stat: "lampLight", kind: "flat", value: 40 },
            { stat: "packCapacity", kind: "flat", value: 10 },
        ],
    },
} satisfies Food;
