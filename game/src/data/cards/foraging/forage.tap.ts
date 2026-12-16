import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.tap",
    name: "Tap",
    rarity: "common",
    icon: "drop",
    description: "A spout and a cup.",
    stats: [{ label: "Does", value: "Resin every turn from now on while the tree stands, until its pool runs dry." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "tap", fatigue: 1, axeTag: "tap", steps: [{ act: "tap" }] },
} satisfies Card;
