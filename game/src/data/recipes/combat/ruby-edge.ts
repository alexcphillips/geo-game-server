import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "ruby-edge",
    inputs: [
        {
            itemId: "iron-sword",
            quantity: 1
        },
        {
            itemId: "ruby",
            quantity: 3
        }
    ],
    output: {
        itemId: "ruby-edge",
        quantity: 1
    },
    skills: [
        {
            skill: "combat",
            level: 8
        }
    ]
} satisfies Recipe;
