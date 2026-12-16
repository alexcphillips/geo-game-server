import type { Recipe } from "#geo/models";

// Torches without coal. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "torch-from-resin",
    inputs: [
        { itemId: "resin", quantity: 1 },
        { itemId: "branches", quantity: 2 },
    ],
    output: { itemId: "torch", quantity: 2 },
} satisfies Recipe;
