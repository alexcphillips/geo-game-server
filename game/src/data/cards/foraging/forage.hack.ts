import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.hack",
    name: "Hack",
    rarity: "common",
    icon: "axe-swing",
    description: "A plain, honest chop.",
    stats: [{ label: "Does", value: "Deal 12 Integrity damage and stir something up." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "chop", fatigue: 1, axeTag: "chop", steps: [{ act: "damage", amount: 12 }] },
} satisfies Card;
