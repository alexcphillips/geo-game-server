import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "bark",
    name: "Bark",
    rarity: "common",
    icon: "wood-pile",
    description: "Strips of bark, peeled while the tree stood.",
    skill: "foraging",
    sellValue: 2,
} satisfies Material;
