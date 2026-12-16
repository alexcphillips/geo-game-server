import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "apple-log",
    name: "Apple Log",
    rarity: "common",
    icon: "log",
    description: "Small, knotty fruitwood with a sweet smoke.",
    skill: "foraging",
    sellValue: 12,
} satisfies Material;
