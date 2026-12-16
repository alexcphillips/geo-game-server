import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "cook-fish-and-chips",
    inputs: [
        {
            itemId: "fish.carp",
            quantity: 1
        },
        {
            itemId: "potato",
            quantity: 2
        }
    ],
    output: {
        itemId: "fish-and-chips",
        quantity: 1
    },
    skills: [
        {
            skill: "cooking",
            level: 4
        }
    ],
    station: "cooking",
    xp: {
        skill: "cooking",
        amount: 30
    }
} satisfies Recipe;
