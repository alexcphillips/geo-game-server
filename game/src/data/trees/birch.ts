import type { TreeSpecies } from "#geo/models";

// PLACEHOLDER: numbers from the foraging prototype.
export default {
    id: "birch",
    name: "Birch",
    description: "A slender white-barked tree.",
    role: "Best for bark and cheap fuel",
    weight: 1,
    integrity: 85,
    logs: { itemId: "birch-log", quantity: 4 },
    bark: { itemId: "bark", quantity: 6 },
    branches: { itemId: "branches", quantity: 5 },
    canopy: { itemId: "birch-seeds", quantity: 3 },
    resin: 2,
    sapwood: "birch-sapwood",
    heartwood: "birch-heartwood",
    growthWeights: { "bracket-fungus": 2, glowcap: 2 },
    xp: 12,
    art: { shape: "round", trunk: "#e9e4d8", mark: "#2b2622", leaf: "#86b35e", fruit: "#c9b26a" },
} satisfies TreeSpecies;
