import type { Card } from "#geo/models";

// PLACEHOLDER: light, ease and charges until the balance pass.
export default {
    id: "catch-your-breath",
    name: "Catch Your Breath",
    rarity: "common",
    icon: "lungs",
    description: "Sit still, breathe slow, let the cave stop pressing in.",
    stats: [{ label: "Does", value: "Ease 10 exposure, after this turn's own." }],
    skill: "mining",
    maxCharges: 60,
    targets: "self",
    mine: { category: "hazard", light: 2, footprint: { shape: "self" }, ease: 10 },
} satisfies Card;
