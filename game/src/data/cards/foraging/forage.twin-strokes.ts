import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.twin-strokes",
    name: "Twin Strokes",
    rarity: "uncommon",
    icon: "wood-axe",
    description: "Left, right.",
    stats: [{ label: "Does", value: "Two hits of 7 Integrity damage. Notch adds to each." }],
    skill: "foraging",
    maxCharges: 30,
    targets: "self",
    forage: { family: "chop", fatigue: 2, axeTag: "chop", steps: [{ act: "damage", amount: 7, hits: 2 }] },
} satisfies Card;
