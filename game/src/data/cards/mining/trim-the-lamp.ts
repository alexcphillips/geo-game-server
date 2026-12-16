import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "trim-the-lamp",
    name: "Trim the Lamp",
    rarity: "common",
    icon: "lantern-flame",
    description: "Trim the wick and top up the oil.",
    stats: [{ label: "Does", value: "Pour a packed fuel into your lamp, up to full." }],
    skill: "mining",
    maxCharges: 60,
    targets: "self",
    mine: { category: "hazard", light: 0, footprint: { shape: "self" }, uses: "fuel" },
} satisfies Card;
