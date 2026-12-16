import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "cook-woodsmans-porridge",
    inputs: [
        { itemId: "wheat", quantity: 2 },
        { itemId: "honey", quantity: 1 },
        { itemId: "apple", quantity: 1 },
    ],
    output: { itemId: "woodsmans-porridge", quantity: 1 },
    skills: [{ skill: "cooking", level: 3 }],
    station: "cooking",
    xp: { skill: "cooking", amount: 20 },
} satisfies Recipe;
