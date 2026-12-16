import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "punk-wood",
    name: "Punk Wood",
    rarity: "common",
    icon: "log",
    description: "Soft, rotten heartwood. Smoulders well.",
    skill: "foraging",
    sellValue: 1,
} satisfies Material;
