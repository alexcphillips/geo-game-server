import type { Food } from "#geo/models";

export default {
    id: "baked-carp",
    name: "Baked Carp",
    rarity: "uncommon",
    sellValue: 6,
    icon: "fried-fish",
    description: "Muddy fish, saved by a long time in the coals.",
    heal: 40,
    effectText: ["Cures Poisoned and Burning"],
    tags: ["fish"],
    actions: [
        { type: "removeStatus", from: "self", status: "poisoned" },
        { type: "removeStatus", from: "self", status: "burning" },
    ],
} satisfies Food;
