import type { Food } from "#geo/models";

export default {
    id: "smoked-sturgeon",
    name: "Smoked Sturgeon",
    rarity: "rare",
    sellValue: 24,
    icon: "fried-fish",
    description: "Rich, dense and slow-smoked.",
    heal: 50,
    effectText: ["Heals 60 more if you're at 35% health or less"],
    tags: ["fish"],
    effects: [
        {
            id: "smoked-sturgeon.low",
            trigger: { event: "foodEaten", as: "actor" },
            conditions: [{ type: "healthBelow", who: "self", fraction: 0.35 }],
            actions: [{ type: "heal", to: "self", amount: 60 }],
        },
    ],
} satisfies Food;
