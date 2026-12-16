import type { Recipe } from "#geo/models";

// Torches from any standard log. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "torch-from-birch",
    inputs: [
        { itemId: "coal", quantity: 1 },
        { itemId: "birch-log", quantity: 1 },
    ],
    output: { itemId: "torch", quantity: 2 },
} satisfies Recipe;
