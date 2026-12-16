import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "iron-sword",
    inputs: [
        {
            itemId: "iron-ore",
            quantity: 12
        },
        {
            itemId: "bones",
            quantity: 4
        }
    ],
    output: {
        itemId: "iron-sword",
        quantity: 1
    },
    skills: [
        {
            skill: "combat",
            level: 3
        }
    ]
} satisfies Recipe;
