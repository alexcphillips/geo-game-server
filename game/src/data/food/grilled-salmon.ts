import type { Food } from "#geo/models";

export default {
    id: "grilled-salmon",
    name: "Grilled Salmon",
    rarity: "common",
    sellValue: 1,
    icon: "fried-fish",
    description: "Pink, flaky and a little smoky.",
    heal: 25,
    effectText: ["Heals 35 more if you're at 35% health or less"],
    tags: ["fish"],
    effects: [
        {
            id: "grilled-salmon.low",
            trigger: { event: "foodEaten", as: "actor" },
            conditions: [{ type: "healthBelow", who: "self", fraction: 0.35 }],
            actions: [{ type: "heal", to: "self", amount: 35 }],
        },
    ],
} satisfies Food;
