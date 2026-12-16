import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.peel-bark",
    name: "Peel Bark",
    rarity: "common",
    icon: "grab",
    description: "Long strips, cleanly.",
    stats: [{ label: "Does", value: "Take 2 bark. Stripped bark lets chops bite deeper." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "strip", fatigue: 1, axeTag: "strip", steps: [{ act: "take", part: "bark", amount: 2 }] },
} satisfies Card;
