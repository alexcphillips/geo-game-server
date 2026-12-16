import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "slice-melon",
    inputs: [
        {
            itemId: "melon",
            quantity: 1
        }
    ],
    output: {
        itemId: "melon-slice",
        quantity: 3
    },
    station: "cooking",
    xp: {
        skill: "cooking",
        amount: 5
    }
} satisfies Recipe;
