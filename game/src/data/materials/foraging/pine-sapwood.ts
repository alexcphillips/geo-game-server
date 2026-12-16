import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "pine-sapwood",
    name: "Pine Sapwood",
    rarity: "common",
    icon: "wood-frame",
    description: "Sticky, pale pine wood.",
    skill: "foraging",
    sellValue: 5,
} satisfies Material;
