import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "breach",
    name: "Breach",
    rarity: "uncommon",
    icon: "dynamite",
    description: "Set a charge and stand back.",
    stats: [{ label: "Does", value: "Blow a radius of 2 with a packed charge. The charge decides what breaks." }],
    skill: "mining",
    maxCharges: 30,
    targets: "self",
    mine: { category: "traversal", light: 3, footprint: { shape: "radius", radius: 2, range: 4 }, uses: "charge" },
} satisfies Card;
