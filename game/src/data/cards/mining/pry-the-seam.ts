import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "pry-the-seam",
    name: "Pry the Seam",
    rarity: "uncommon",
    icon: "minerals",
    description: "Work the ore loose and leave the wall standing.",
    stats: [{ label: "Does", value: "Pick only the ore within 1 of a tile next to you, up to your pickaxe's tier. The rock stays." }],
    skill: "mining",
    maxCharges: 60,
    targets: "self",
    mine: { category: "resource", light: 3, footprint: { shape: "radius", radius: 1, range: 1 }, dig: "pick", only: "ore" },
} satisfies Card;
