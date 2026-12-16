import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "widowmaker",
    inputs: [
        { itemId: "venomfang-dagger", quantity: 1 },
        { itemId: "queens-fang", quantity: 1 },
        { itemId: "brood-gland", quantity: 10 },
    ],
    output: { itemId: "widowmaker", quantity: 1 },
    skills: [
        { skill: "slayer", level: 4 },
        { skill: "combat", level: 8 },
    ],
} satisfies Recipe;
