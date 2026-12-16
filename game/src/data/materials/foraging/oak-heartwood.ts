import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "oak-heartwood",
    name: "Oak Heartwood",
    rarity: "uncommon",
    icon: "wood-beam",
    description: "Dark, dense oak from the very centre. Prized by builders.",
    skill: "foraging",
    sellValue: 18,
} satisfies Material;
