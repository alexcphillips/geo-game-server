import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "cook-pumpkin-soup",
    inputs: [
        {
            itemId: "pumpkin",
            quantity: 1
        },
        {
            itemId: "carrot",
            quantity: 2
        }
    ],
    output: {
        itemId: "pumpkin-soup",
        quantity: 1
    },
    skills: [
        {
            skill: "cooking",
            level: 3
        }
    ],
    station: "cooking",
    xp: {
        skill: "cooking",
        amount: 25
    }
} satisfies Recipe;
