import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "coal-dusted-wraps",
    inputs: [
        {
            itemId: "slime-grip-wraps",
            quantity: 1
        },
        {
            itemId: "coal",
            quantity: 15
        }
    ],
    output: {
        itemId: "coal-dusted-wraps",
        quantity: 1
    },
    skills: [
        {
            skill: "combat",
            level: 4
        }
    ]
} satisfies Recipe;
