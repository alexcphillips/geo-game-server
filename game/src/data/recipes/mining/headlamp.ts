import type { Recipe } from "#geo/models";

// Its gold comes from geodes before a pick can mine it. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "headlamp",
    inputs: [
        { itemId: "iron-ore", quantity: 8 },
        { itemId: "coal", quantity: 6 },
        { itemId: "gold-ore", quantity: 3 },
    ],
    output: { itemId: "headlamp", quantity: 1 },
} satisfies Recipe;
