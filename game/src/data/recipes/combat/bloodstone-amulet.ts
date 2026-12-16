import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "bloodstone-amulet",
    inputs: [
        {
            itemId: "ruby",
            quantity: 2
        },
        {
            itemId: "gold-ore",
            quantity: 3
        }
    ],
    output: {
        itemId: "bloodstone-amulet",
        quantity: 1
    }
} satisfies Recipe;
