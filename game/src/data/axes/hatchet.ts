import type { Axe } from "#geo/models";

export default {
    id: "hatchet",
    name: "Hatchet",
    rarity: "uncommon",
    icon: "hatchet",
    description: "Light and precise, for peeling and careful cuts.",
    axe: { tags: ["chop", "strip", "careful"], strip: 1 },
    sellValue: 40,
} satisfies Axe;
