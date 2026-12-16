import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "birch-sapwood",
    name: "Birch Sapwood",
    rarity: "common",
    icon: "wood-frame",
    description: "The pale living wood under birch bark.",
    skill: "foraging",
    sellValue: 4,
} satisfies Material;
