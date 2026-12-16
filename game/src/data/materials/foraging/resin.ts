import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "resin",
    name: "Resin",
    rarity: "uncommon",
    icon: "drop",
    description: "Golden sap tapped from a standing tree.",
    skill: "foraging",
    sellValue: 5,
} satisfies Material;
