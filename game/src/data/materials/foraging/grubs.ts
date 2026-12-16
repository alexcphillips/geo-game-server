import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "grubs",
    name: "Grubs",
    rarity: "common",
    icon: "maggot",
    description: "Fat larvae from rotting wood. Fish love them.",
    skill: "foraging",
    sellValue: 2,
} satisfies Material;
