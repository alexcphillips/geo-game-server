import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.catch-breath",
    name: "Catch Breath",
    rarity: "common",
    icon: "lungs",
    description: "A moment's rest.",
    stats: [{ label: "Does", value: "Recover 4 Fatigue." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "recover", fatigue: -4, oncePerRun: true },
} satisfies Card;
