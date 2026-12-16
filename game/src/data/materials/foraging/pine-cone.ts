import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "pine-cone",
    name: "Pine Cone",
    rarity: "common",
    icon: "pine-tree",
    description: "A tight, sappy cone.",
    skill: "foraging",
    sellValue: 2,
} satisfies Material;
