import type { Talisman } from "#geo/models";

export default {
    id: "skull-ring",
    name: "Skull Ring",
    rarity: "rare",
    icon: "skull-ring",
    description: "The skull grins wider after a hunt.",
    modifiers: [{ stat: "slayerXp", kind: "percent", value: 0.06 }],
} satisfies Talisman;
