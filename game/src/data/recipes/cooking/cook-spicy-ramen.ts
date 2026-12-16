import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "cook-spicy-ramen",
    inputs: [
        {
            itemId: "wheat",
            quantity: 3
        },
        {
            itemId: "tiny-ember",
            quantity: 2
        }
    ],
    output: {
        itemId: "spicy-ramen",
        quantity: 1
    },
    skills: [
        {
            skill: "cooking",
            level: 5
        }
    ],
    station: "cooking",
    xp: {
        skill: "cooking",
        amount: 30
    }
} satisfies Recipe;
