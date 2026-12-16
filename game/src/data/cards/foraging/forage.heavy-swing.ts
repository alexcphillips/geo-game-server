import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.heavy-swing",
    name: "Heavy Swing",
    rarity: "uncommon",
    icon: "heavy-fall",
    description: "Everything behind it.",
    stats: [{ label: "Does", value: "Deal 26 Integrity damage. Loud: it mostly stirs up animals, and scares off a woodpecker." }],
    skill: "foraging",
    maxCharges: 30,
    targets: "self",
    forage: { family: "chop", fatigue: 3, axeTag: "heavy", noise: 2, steps: [{ act: "damage", amount: 26, knotty: 0.6 }] },
} satisfies Card;
