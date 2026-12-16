import type { Food } from "#geo/models";

export default {
    id: "pike-fillet",
    name: "Pike Fillet",
    rarity: "uncommon",
    sellValue: 6,
    icon: "fried-fish",
    description: "Firm white meat, every bone picked out.",
    heal: 40,
    quick: true,
    effectText: ["Quick: eating it doesn't take your turn"],
    tags: ["fish"],
} satisfies Food;
