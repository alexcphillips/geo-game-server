import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "pumpkin-soup",
    name: "Pumpkin Soup",
    rarity: "uncommon",
    sellValue: 4,
    icon: "cooking-pot",
    description: "Thick enough to stand a spoon in. It sits in you like armor.",
    effectText: [
        "Start each fight with a Barrier of 10"
    ],
    tags: [
        "hearty"
    ],
    meal: {
        effects: [
            {
                id: "pumpkin-soup.barrier",
                trigger: {
                    event: "battleStart"
                },
                actions: [
                    {
                        type: "barrier",
                        to: "self",
                        amount: 10
                    }
                ]
            }
        ]
    }
} satisfies Food;
