import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "oak-log",
    name: "Oak Log",
    rarity: "common",
    icon: "log",
    description: "Heavy, close-grained timber.",
    skill: "foraging",
    sellValue: 6,
} satisfies Material;
