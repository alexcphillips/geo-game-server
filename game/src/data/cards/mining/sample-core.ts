import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "sample-core",
    name: "Sample Core",
    rarity: "common",
    icon: "stone-tablet",
    description: "Drive a thin rod down and read what comes up with it.",
    stats: [{ label: "Does", value: "Reveal every tile 12 deep under a tile next to you, and what any ore there holds." }],
    skill: "mining",
    maxCharges: 60,
    targets: "self",
    mine: { category: "info", light: 2, footprint: { shape: "column", length: 12, range: 1 }, reveal: { what: "all" } },
} satisfies Card;
