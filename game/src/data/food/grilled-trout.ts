import type { Food } from "#geo/models";

export default {
    id: "grilled-trout",
    name: "Grilled Trout",
    rarity: "common",
    icon: "fried-fish",
    description: "Charred skin, flaky middle.",
    heal: 15,
    effectText: ["Well Fed: heals 8 at the start of each of your next 3 turns"],
    tags: ["fish"],
    actions: [{ type: "applyStatus", to: "self", status: "well-fed" }],
} satisfies Food;
