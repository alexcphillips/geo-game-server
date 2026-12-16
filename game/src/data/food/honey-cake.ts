import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "honey-cake",
    name: "Honey Cake",
    rarity: "uncommon",
    sellValue: 12,
    icon: "cake-slice",
    description: "Dense, sticky and still warm. Cuts close up faster.",
    effectText: ["Max health +10%", "Heals on you +30%"],
    tags: ["sweet"],
    meal: {
        modifiers: [
            { stat: "maxHealth", kind: "percent", value: 0.1 },
            { stat: "mending", kind: "flat", value: 0.3 },
        ],
    },
} satisfies Food;
