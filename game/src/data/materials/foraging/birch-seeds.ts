import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "birch-seeds",
    name: "Birch Seeds",
    rarity: "common",
    icon: "seedling",
    description: "Tiny winged seeds from a birch catkin.",
    skill: "foraging",
    sellValue: 2,
} satisfies Material;
