import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "cook-anglers-chowder",
    inputs: [
        { itemId: "fish.perch", quantity: 2 },
        { itemId: "potato", quantity: 1 },
        { itemId: "corn", quantity: 1 },
    ],
    output: { itemId: "anglers-chowder", quantity: 1 },
    skills: [{ skill: "cooking", level: 5 }],
    station: "cooking",
    xp: { skill: "cooking", amount: 25 },
} satisfies Recipe;
