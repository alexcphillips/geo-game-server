import type { Recipe } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "card-quick-slash",
    inputs: [
        {
            itemId: "iron-ore",
            quantity: 6
        },
        {
            itemId: "bones",
            quantity: 2
        }
    ],
    output: {
        itemId: "card.quick-slash",
        quantity: 1
    },
    skills: [
        {
            skill: "combat",
            level: 3
        }
    ]
} satisfies Recipe;
