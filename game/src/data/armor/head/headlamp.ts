import type { Armor } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "headlamp",
    name: "Headlamp",
    rarity: "uncommon",
    icon: "mining-helmet",
    description: "A lamp on a helmet. Both hands free, and a longer way down before the dark.",
    slot: "head",
    modifiers: [{ stat: "lampLight", kind: "flat", value: 60 }],
} satisfies Armor;
