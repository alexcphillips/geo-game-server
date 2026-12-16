import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "gamblers-band",
    inputs: [
        {
            itemId: "gold-ore",
            quantity: 5
        }
    ],
    output: {
        itemId: "gamblers-band",
        quantity: 1
    }
} satisfies Recipe;
