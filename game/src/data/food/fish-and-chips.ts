import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "fish-and-chips",
    name: "Fish and Chips",
    rarity: "uncommon",
    sellValue: 9,
    icon: "fried-fish",
    description: "Greasy, salty, and gone before you know it.",
    heal: 75,
    tags: [
        "fish",
        "hearty"
    ]
} satisfies Food;
