import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "birch-heartwood",
    name: "Birch Heartwood",
    rarity: "uncommon",
    icon: "wood-beam",
    description: "Birch's core, a little darker than the rest.",
    skill: "foraging",
    sellValue: 5,
} satisfies Material;
