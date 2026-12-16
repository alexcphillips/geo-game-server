import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "pine-log",
    name: "Pine Log",
    rarity: "common",
    icon: "log",
    description: "Straight and resinous.",
    skill: "foraging",
    sellValue: 4,
} satisfies Material;
