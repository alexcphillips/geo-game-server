import type { TreeSpecies } from "#geo/models";

// PLACEHOLDER: numbers from the foraging prototype.
export default {
    id: "pine",
    name: "Pine",
    description: "A tall, sticky pine.",
    role: "Best for resin",
    weight: 1,
    integrity: 100,
    logs: { itemId: "pine-log", quantity: 6 },
    bark: { itemId: "bark", quantity: 3 },
    branches: { itemId: "branches", quantity: 4 },
    canopy: { itemId: "pine-cone", quantity: 4 },
    resin: 7,
    sapwood: "pine-sapwood",
    heartwood: "pine-heartwood",
    growthWeights: { "grub-colony": 2.5, "heart-rot": 1.5 },
    xp: 14,
    art: { shape: "cone", trunk: "#8a5a3c", mark: "#4d2f1f", leaf: "#2f5e46", fruit: "#7a5232" },
} satisfies TreeSpecies;
