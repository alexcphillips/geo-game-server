import type { SlayerLine } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "spiders",
    name: "Spiders",
    tiers: [
        { targets: ["spider"], kills: 10, boss: "broodmother", cost: 100, level: 1, xp: 75 },
        { targets: ["tarantula"], kills: 10, boss: "brood-queen", cost: 400, level: 3, xp: 200 },
    ],
} satisfies SlayerLine;
