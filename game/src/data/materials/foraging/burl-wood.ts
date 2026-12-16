import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "burl-wood",
    name: "Burl Wood",
    rarity: "rare",
    icon: "knot",
    description: "A swirling knot of wood from a burl. Rare and beautiful.",
    skill: "foraging",
    sellValue: 40,
} satisfies Material;
