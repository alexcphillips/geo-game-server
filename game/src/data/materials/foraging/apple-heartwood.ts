import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "apple-heartwood",
    name: "Apple Heartwood",
    rarity: "uncommon",
    icon: "wood-beam",
    description: "Rosy fruitwood, fine for carving.",
    skill: "foraging",
    sellValue: 6,
} satisfies Material;
