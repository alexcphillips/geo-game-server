import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "gilded-belt",
    inputs: [
        {
            itemId: "leather-belt",
            quantity: 1
        },
        {
            itemId: "gold-ore",
            quantity: 6
        }
    ],
    output: {
        itemId: "gilded-belt",
        quantity: 1
    }
} satisfies Recipe;
