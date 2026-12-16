import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "apple",
    name: "Apple",
    rarity: "common",
    icon: "shiny-apple",
    description: "Picked straight off the branch.",
    skill: "foraging",
    sellValue: 3,
} satisfies Material;
