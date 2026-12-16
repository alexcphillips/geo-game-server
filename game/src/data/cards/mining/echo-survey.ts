import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "echo-survey",
    name: "Echo Survey",
    rarity: "uncommon",
    icon: "musical-notes",
    description: "Strike the wall and listen for where the rock gives way to hollows.",
    stats: [{ label: "Does", value: "Reveal open space within 10 tiles of you, through rock. Not ore." }],
    skill: "mining",
    maxCharges: 40,
    targets: "self",
    mine: { category: "info", light: 4, footprint: { shape: "radius", radius: 10, range: 0 }, reveal: { what: "open" } },
} satisfies Card;
