import type { Talisman } from "#geo/models";

export default {
    id: "scarab-charm",
    name: "Scarab Charm",
    rarity: "uncommon",
    icon: "scarab-beetle",
    description: "Dug up, and eager to help dig.",
    modifiers: [{ stat: "archaeologyXp", kind: "percent", value: 0.04 }],
} satisfies Talisman;
