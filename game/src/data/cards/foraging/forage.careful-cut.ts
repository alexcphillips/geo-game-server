import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.careful-cut",
    name: "Careful Cut",
    rarity: "uncommon",
    icon: "hand-saw",
    description: "Slow and quiet.",
    stats: [{ label: "Does", value: "Deal 4 Integrity damage and take a piece of the exposed layer. Quiet: it stirs up fungus and grubs, never animals." }],
    skill: "foraging",
    maxCharges: 30,
    targets: "self",
    forage: { family: "chop", fatigue: 1, axeTag: "careful", noise: 0, steps: [{ act: "damage", amount: 4, perNotch: 0 }, { act: "take", part: "layer", amount: 1, knotty: 2 }, { act: "freeBurl" }] },
} satisfies Card;
