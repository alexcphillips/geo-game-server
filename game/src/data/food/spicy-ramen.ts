import type { Food } from "#geo/models";

export default {
    id: "spicy-ramen",
    name: "Spicy Ramen",
    rarity: "uncommon",
    sellValue: 5,
    icon: "noodles",
    description: "Your eyes water. Your arms feel stronger.",
    effectText: ["Attack +20%"],
    tags: ["spicy"],
    meal: { modifiers: [{ stat: "attack", kind: "percent", value: 0.2 }] },
} satisfies Food;
