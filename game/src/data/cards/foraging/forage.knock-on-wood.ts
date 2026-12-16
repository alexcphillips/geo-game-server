import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.knock-on-wood",
    name: "Knock on Wood",
    rarity: "rare",
    icon: "knot",
    description: "Listen to how it rings.",
    stats: [{ label: "Does", value: "Reveal hidden traits and the resin left in the tree." }],
    skill: "foraging",
    maxCharges: 20,
    targets: "self",
    forage: { family: "inspect", fatigue: 0, oncePerRun: true, steps: [{ act: "inspect" }] },
} satisfies Card;
