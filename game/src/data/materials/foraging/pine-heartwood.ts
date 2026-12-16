import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "pine-heartwood",
    name: "Pine Heartwood",
    rarity: "uncommon",
    icon: "wood-beam",
    description: "Amber-streaked pine core, heavy with resin.",
    skill: "foraging",
    sellValue: 8,
} satisfies Material;
