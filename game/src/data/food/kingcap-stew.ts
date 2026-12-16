import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. Kingcaps only grow on honied fungus, so this is rare.
export default {
    id: "kingcap-stew",
    name: "Kingcap Stew",
    rarity: "epic",
    sellValue: 70,
    icon: "cooking-pot",
    description: "Earthy and enormous. You feel like you could take a falling tree.",
    effectText: ["Max health +20%", "Defense +3"],
    tags: ["hearty"],
    meal: {
        modifiers: [
            { stat: "maxHealth", kind: "percent", value: 0.2 },
            { stat: "defense", kind: "flat", value: 3 },
        ],
    },
} satisfies Food;
