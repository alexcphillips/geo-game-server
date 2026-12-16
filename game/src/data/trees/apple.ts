import type { TreeSpecies } from "#geo/models";

// PLACEHOLDER: numbers from the foraging prototype.
export default {
    id: "apple",
    name: "Apple",
    description: "A gnarled old apple tree.",
    role: "Best for fruit and seeds",
    weight: 1,
    integrity: 75,
    logs: { itemId: "apple-log", quantity: 3 },
    bark: { itemId: "bark", quantity: 2 },
    branches: { itemId: "branches", quantity: 3 },
    canopy: { itemId: "apple", quantity: 8 },
    resin: 1,
    sapwood: "apple-sapwood",
    heartwood: "apple-heartwood",
    growthWeights: { beehive: 2.5, squirrel: 1.5 },
    xp: 10,
    art: { shape: "round", trunk: "#7a6a5a", mark: "#463b31", leaf: "#5d8f45", fruit: "#d0453a" },
} satisfies TreeSpecies;
