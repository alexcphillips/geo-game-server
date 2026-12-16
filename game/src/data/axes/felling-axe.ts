import type { Axe } from "#geo/models";

export default {
    id: "felling-axe",
    name: "Felling Axe",
    rarity: "common",
    icon: "wood-axe",
    description: "Heavy head, long haft. Made for bringing trees down.",
    axe: { tags: ["chop", "heavy", "notch"], chop: 3 },
    sellValue: 10,
} satisfies Axe;
