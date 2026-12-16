import type { TreeSpecies } from "#geo/models";

// PLACEHOLDER: numbers from the foraging prototype.
export default {
    id: "oak",
    name: "Oak",
    description: "A broad, slow-grown oak.",
    role: "Best for logs and heartwood",
    weight: 1,
    integrity: 115,
    logs: { itemId: "oak-log", quantity: 7 },
    bark: { itemId: "bark", quantity: 4 },
    branches: { itemId: "branches", quantity: 4 },
    canopy: { itemId: "acorn", quantity: 6 },
    resin: 3,
    sapwood: "oak-sapwood",
    heartwood: "oak-heartwood",
    growthWeights: { squirrel: 2.5, "grub-colony": 1.5 },
    xp: 18,
    art: { shape: "round", trunk: "#6b4a33", mark: "#3e2a1d", leaf: "#4f7a3a", fruit: "#a8743a" },
} satisfies TreeSpecies;
