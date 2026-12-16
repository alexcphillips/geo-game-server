import type { Material } from "#geo/models";

// PLACEHOLDER: sell value from the foraging prototype; foraging Runs don't give it yet.
export default {
    id: "ivy-fiber",
    name: "Ivy Fiber",
    rarity: "common",
    icon: "vine-leaf",
    description: "Tough strands stripped from climbing ivy.",
    skill: "foraging",
    sellValue: 1,
} satisfies Material;
