import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "branches",
    name: "Branches",
    rarity: "common",
    icon: "tree-branch",
    description: "Pruned limbs. Good kindling.",
    skill: "foraging",
    sellValue: 1,
} satisfies Material;
