import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "bake-bread",
    inputs: [
        {
            itemId: "wheat",
            quantity: 2
        }
    ],
    output: {
        itemId: "bread",
        quantity: 1
    },
    station: "cooking",
    xp: {
        skill: "cooking",
        amount: 5
    }
} satisfies Recipe;
