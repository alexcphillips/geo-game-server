import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "birch-log",
    name: "Birch Log",
    rarity: "common",
    icon: "log",
    description: "Pale, light timber. Burns fast and hot.",
    skill: "foraging",
    sellValue: 12,
} satisfies Material;
