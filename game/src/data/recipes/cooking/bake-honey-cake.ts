import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "bake-honey-cake",
    inputs: [
        { itemId: "wheat", quantity: 2 },
        { itemId: "honey", quantity: 2 },
        { itemId: "apple", quantity: 1 },
    ],
    output: { itemId: "honey-cake", quantity: 1 },
    skills: [{ skill: "cooking", level: 3 }],
    station: "cooking",
    xp: { skill: "cooking", amount: 20 },
} satisfies Recipe;
