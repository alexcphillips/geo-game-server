import type { Recipe } from "#geo/models";

// Light from the forest. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "lamp-oil-from-glowcap",
    inputs: [{ itemId: "glowcap", quantity: 1 }],
    output: { itemId: "lamp-oil", quantity: 1 },
} satisfies Recipe;
