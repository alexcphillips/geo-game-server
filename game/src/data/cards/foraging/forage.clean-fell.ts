import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.clean-fell",
    name: "Clean Fell",
    rarity: "rare",
    icon: "logging",
    description: "Down exactly where you meant.",
    stats: [{ label: "Does", value: "Deal 10 + 8 per Notch, spending all Notch. If it fells the tree, the fall gets bonus Foraging Fortune per Notch spent." }],
    skill: "foraging",
    maxCharges: 20,
    targets: "self",
    forage: { family: "chop", fatigue: 2, axeTag: "notch", steps: [{ act: "damage", amount: 10, perNotch: 8, spendNotch: true, fortunePerNotch: 25 }] },
} satisfies Card;
