import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "steady-strike",
    name: "Steady Strike",
    rarity: "common",
    icon: "mining",
    description: "A careful swing that never cracks the seam.",
    stats: [{ label: "Does", value: "Pick a tunnel 2 tiles long, up to your pickaxe's tier." }],
    skill: "mining",
    maxCharges: 200,
    targets: "self",
    mine: { category: "traversal", light: 2, footprint: { shape: "tunnel", length: 2, width: 1 }, dig: "pick" },
} satisfies Card;
