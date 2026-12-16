import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "bracket-fungus",
    name: "Bracket Fungus",
    rarity: "uncommon",
    icon: "mushroom-gills",
    description: "A woody shelf fungus that feeds on bark.",
    skill: "foraging",
    sellValue: 4,
} satisfies Material;
