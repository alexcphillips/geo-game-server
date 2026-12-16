import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "spiked-buckler",
    inputs: [
        {
            itemId: "plank-shield",
            quantity: 1
        },
        {
            itemId: "iron-ore",
            quantity: 8
        }
    ],
    output: {
        itemId: "spiked-buckler",
        quantity: 1
    },
    skills: [
        {
            skill: "combat",
            level: 3
        }
    ]
} satisfies Recipe;
