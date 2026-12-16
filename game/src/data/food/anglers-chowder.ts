import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. A fishing meal: it counts cast by cast.
export default {
    id: "anglers-chowder",
    name: "Angler's Chowder",
    rarity: "uncommon",
    sellValue: 6,
    icon: "cooking-pot",
    description: "Small fish, potato and corn, eaten on the bank. Steady hands after.",
    effectText: ["Fishing Power +3", "20% chance a cast keeps its bait", "Fishing only"],
    tags: ["fish"],
    meal: {
        activity: "fishing",
        lasts: 15,
        modifiers: [
            { stat: "fishingPower", kind: "flat", value: 3 },
            { stat: "baitSaveChance", kind: "flat", value: 0.2 },
        ],
    },
} satisfies Food;
