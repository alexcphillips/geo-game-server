import type { Talisman } from "#geo/models";

export default {
    id: "lantern-charm",
    name: "Lantern Charm",
    rarity: "uncommon",
    icon: "lantern-flame",
    description: "A flame that burns without fuel, or warmth.",
    modifiers: [{ stat: "necromancyXp", kind: "percent", value: 0.04 }],
} satisfies Talisman;
