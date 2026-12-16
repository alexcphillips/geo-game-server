import type { Recipe } from "#geo/models";

// Ivy twisted into rope. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "rope-from-ivy",
    inputs: [{ itemId: "ivy-fiber", quantity: 3 }],
    output: { itemId: "rope", quantity: 1 },
} satisfies Recipe;
