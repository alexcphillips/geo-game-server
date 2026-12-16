import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "trace-the-vein",
    name: "Trace the Vein",
    rarity: "uncommon",
    icon: "gold-nuggets",
    description: "Follow a seam by its colour in the rock.",
    stats: [{ label: "Does", value: "Aim at ore you can see or a glint: reveal up to 24 tiles of ore joined to it, and what it holds." }],
    skill: "mining",
    maxCharges: 40,
    targets: "self",
    mine: { category: "info", light: 3, footprint: { shape: "tile", range: 6 }, reveal: { what: "vein", tiles: 24 } },
} satisfies Card;
