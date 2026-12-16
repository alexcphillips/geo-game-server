import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.gentle-pick",
    name: "Gentle Pick",
    rarity: "common",
    icon: "open-palm",
    description: "Reach up and pluck.",
    stats: [{ label: "Does", value: "Take 2 from the canopy." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "strip", fatigue: 1, steps: [{ act: "take", part: "canopy", amount: 2 }] },
} satisfies Card;
