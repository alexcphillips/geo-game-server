import type { Axe } from "#geo/models";

export default {
    id: "foresters-axe",
    name: "Forester's Axe",
    rarity: "uncommon",
    icon: "axe-in-stump",
    description: "A woodsman's axe with a tapping spout in the poll.",
    axe: { tags: ["chop", "tap", "careful"], tap: 1 },
    sellValue: 40,
} satisfies Axe;
