import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.undercut",
    name: "Undercut",
    rarity: "common",
    icon: "axe-in-stump",
    description: "Cut the notch first.",
    stats: [{ label: "Does", value: "Deal 6 Integrity damage, quietly, and add 1 Notch (max 4). Later chops deal +3 per Notch." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "notch", fatigue: 1, axeTag: "notch", steps: [{ act: "damage", amount: 6, perNotch: 0 }, { act: "notch", amount: 1 }] },
} satisfies Card;
