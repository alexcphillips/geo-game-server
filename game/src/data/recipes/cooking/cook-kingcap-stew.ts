import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "cook-kingcap-stew",
    inputs: [
        { itemId: "kingcap", quantity: 1 },
        { itemId: "amber-cap", quantity: 2 },
    ],
    output: { itemId: "kingcap-stew", quantity: 1 },
    skills: [{ skill: "cooking", level: 8 }],
    station: "cooking",
    xp: { skill: "cooking", amount: 60 },
} satisfies Recipe;
