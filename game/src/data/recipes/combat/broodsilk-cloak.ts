import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "broodsilk-cloak",
    inputs: [
        { itemId: "silk-spool", quantity: 20 },
        { itemId: "brood-gland", quantity: 5 },
    ],
    output: { itemId: "broodsilk-cloak", quantity: 1 },
    skills: [{ skill: "slayer", level: 2 }],
} satisfies Recipe;
