import type { Talisman } from "#geo/models";

export default {
    id: "compass-rose",
    name: "Compass Rose",
    rarity: "uncommon",
    icon: "compass",
    description: "Points to whatever your collection is still missing.",
    modifiers: [{ stat: "curationXp", kind: "percent", value: 0.04 }],
} satisfies Talisman;
