import type { Recipe } from "#geo/models";

// Light without coins. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "lamp-oil",
    inputs: [
        { itemId: "coal", quantity: 1 },
    ],
    output: { itemId: "lamp-oil", quantity: 1 },
} satisfies Recipe;
