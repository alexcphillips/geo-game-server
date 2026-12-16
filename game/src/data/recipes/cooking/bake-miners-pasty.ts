import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "bake-miners-pasty",
    inputs: [
        { itemId: "wheat", quantity: 2 },
        { itemId: "potato", quantity: 2 },
        { itemId: "carrot", quantity: 1 },
    ],
    output: { itemId: "miners-pasty", quantity: 1 },
    skills: [{ skill: "cooking", level: 4 }],
    station: "cooking",
    xp: { skill: "cooking", amount: 25 },
} satisfies Recipe;
