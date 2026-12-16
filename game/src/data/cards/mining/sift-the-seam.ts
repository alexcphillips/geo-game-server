import type { Card } from "#geo/models";

// PLACEHOLDER: light, fortune and charges until the balance pass.
export default {
    id: "sift-the-seam",
    name: "Sift the Seam",
    rarity: "rare",
    icon: "crystal-cluster",
    description: "One tile, slowly, picking the good stone out of the dross.",
    stats: [{ label: "Does", value: "Pick one tile next to you, up to your pickaxe's tier, with +150 Mining Fortune." }],
    skill: "mining",
    maxCharges: 40,
    targets: "self",
    mine: { category: "resource", light: 3, footprint: { shape: "tile", range: 1 }, dig: "pick", fortune: 150 },
} satisfies Card;
