import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "oak-sapwood",
    name: "Oak Sapwood",
    rarity: "common",
    icon: "wood-frame",
    description: "The pale living wood under oak bark.",
    skill: "foraging",
    sellValue: 6,
} satisfies Material;
