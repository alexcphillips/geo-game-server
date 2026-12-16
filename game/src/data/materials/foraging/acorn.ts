import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "acorn",
    name: "Acorn",
    rarity: "common",
    icon: "acorn",
    description: "An oak's seed, still in its cap.",
    skill: "foraging",
    sellValue: 2,
} satisfies Material;
