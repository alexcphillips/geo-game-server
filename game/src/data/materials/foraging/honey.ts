import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "honey",
    name: "Honey",
    rarity: "uncommon",
    icon: "honeypot",
    description: "Wild honey from a hive in the branches.",
    skill: "foraging",
    sellValue: 6,
} satisfies Material;
