import type { Food } from "#geo/models";

export default {
    id: "california-roll",
    name: "California Roll",
    rarity: "uncommon",
    icon: "sushis",
    description: "Neat, cold and surprisingly filling.",
    heal: 30,
    effectText: ["Barrier of 30: soaks damage until it breaks"],
    tags: ["fish"],
    actions: [{ type: "barrier", to: "self", amount: 30 }],
} satisfies Food;
