import type { Food } from "#geo/models";

export default {
    id: "grilled-perch",
    name: "Grilled Perch",
    rarity: "common",
    sellValue: 1,
    icon: "fried-fish",
    description: "Small and bony, but hot.",
    heal: 20,
    quick: true,
    effectText: ["Quick: eating it doesn't take your turn"],
    tags: ["fish"],
} satisfies Food;
