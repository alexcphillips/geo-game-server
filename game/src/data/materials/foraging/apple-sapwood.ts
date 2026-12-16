import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "apple-sapwood",
    name: "Apple Sapwood",
    rarity: "common",
    icon: "wood-frame",
    description: "Pale fruitwood from under the bark.",
    skill: "foraging",
    sellValue: 4,
} satisfies Material;
