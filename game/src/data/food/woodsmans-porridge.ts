import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. A foraging meal: it counts only on fresh trees.
export default {
    id: "woodsmans-porridge",
    name: "Woodsman's Porridge",
    rarity: "uncommon",
    sellValue: 8,
    icon: "bowl-of-rice",
    description: "Oats, apple and a spoon of wild honey. Good for a long day at the axe.",
    effectText: ["Fatigue +3 on each fresh tree", "Foraging Fortune +20", "Foraging only"],
    tags: ["sweet"],
    meal: {
        activity: "foraging",
        lasts: 4,
        modifiers: [
            { stat: "foragingFatigue", kind: "flat", value: 3 },
            { stat: "foragingFortune", kind: "flat", value: 20 },
        ],
    },
} satisfies Food;
