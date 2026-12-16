import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "shellbreaker-mace",
    inputs: [
        {
            itemId: "iron-ore",
            quantity: 15
        },
        {
            itemId: "sturdy-shell",
            quantity: 5
        },
        {
            itemId: "shiny-shell",
            quantity: 3
        }
    ],
    output: {
        itemId: "shellbreaker-mace",
        quantity: 1
    },
    skills: [
        {
            skill: "combat",
            level: 5
        }
    ]
} satisfies Recipe;
