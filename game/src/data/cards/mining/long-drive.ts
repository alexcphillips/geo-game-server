import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "long-drive",
    name: "Long Drive",
    rarity: "uncommon",
    icon: "drill",
    description: "Put your back into it and keep going. Fewer stops, more oil burned.",
    stats: [{ label: "Does", value: "Pick a tunnel 4 tiles long, up to your pickaxe's tier." }],
    skill: "mining",
    maxCharges: 80,
    targets: "self",
    mine: { category: "traversal", light: 5, footprint: { shape: "tunnel", length: 4, width: 1 }, dig: "pick" },
} satisfies Card;
