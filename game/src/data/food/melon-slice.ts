import type { Food } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "melon-slice",
    name: "Melon Slice",
    rarity: "common",
    icon: "hypersonic-melon",
    description: "Cold, sweet, and quick to eat.",
    heal: 8,
    quick: true,
    tags: [
        "sweet"
    ],
    sellValue: 1
} satisfies Food;
