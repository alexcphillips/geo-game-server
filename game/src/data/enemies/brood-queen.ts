import type { Enemy } from "#geo/models";

// Tier II. Slayer boss (data/slayer/spiders.ts): no habitats and not in
// config/spawns, so it only ever comes to the player who summoned it. Its
// chests are the whole reward for the quest. PLACEHOLDER numbers, and the
// tarantula's sprite until it has its own.
export default {
    id: "brood-queen",
    name: "Brood Queen",
    sprite: "tarantula",
    tier: 2,
    stats: { maxHealth: 130, attack: 22, defense: 2, speed: 13 },
    moves: [
        {
            id: "venom-bite",
            name: "Venom Bite",
            weight: 3,
            actions: [
                { type: "attack", to: "other", amount: { stat: "attack", multiplier: 0.8 }, delivery: "melee" },
                { type: "applyStatus", to: "other", status: "poisoned" },
            ],
        },
        {
            id: "broodling-swarm",
            name: "Broodling Swarm",
            weight: 2,
            actions: [{ type: "attack", to: "other", amount: { stat: "attack", multiplier: 0.35 }, hits: 3, delivery: "melee" }],
        },
        // A wind-up, seen coming: guard up, then the big one.
        {
            id: "rear-up",
            name: "Rear Up",
            weight: 2,
            actions: [{ type: "guard", to: "self", amount: { stat: "attack", multiplier: 0.5 } }],
            next: "impale",
        },
        {
            id: "impale",
            name: "Impale",
            weight: 0,
            actions: [{ type: "attack", to: "other", amount: { stat: "attack", multiplier: 1.6 }, delivery: "melee" }],
        },
    ],
    loot: [],
    chests: {
        chance: 1,
        offers: [
            {
                tier: "plain",
                chance: 1,
                pools: [
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "brood-gland", weight: 1, quantity: { min: 2, max: 3 } },
                        ],
                    },
                    {
                        rolls: { min: 2, max: 2 },
                        entries: [
                            { itemId: "spider-fang", weight: 1, quantity: { min: 5, max: 8 } },
                            { itemId: "silk-spool", weight: 1, quantity: { min: 4, max: 6 } },
                        ],
                    },
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "silk-spool", weight: 91, quantity: { min: 2, max: 4 } },
                            { itemId: "queens-fang", weight: 4, quantity: { min: 1, max: 1 } },
                            { itemId: "weavers-band", weight: 3, quantity: { min: 1, max: 1 } },
                            { itemId: "pet.tarantula.common", weight: 2, quantity: { min: 1, max: 1 } },
                        ],
                    },
                ],
            },
            {
                tier: "gold",
                chance: 1,
                pools: [
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "brood-gland", weight: 1, quantity: { min: 4, max: 6 } },
                        ],
                    },
                    {
                        rolls: { min: 2, max: 2 },
                        entries: [
                            { itemId: "spider-fang", weight: 1, quantity: { min: 8, max: 12 } },
                            { itemId: "silk-spool", weight: 1, quantity: { min: 6, max: 10 } },
                        ],
                    },
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "silk-spool", weight: 70, quantity: { min: 6, max: 10 } },
                            { itemId: "queens-fang", weight: 15, quantity: { min: 1, max: 1 } },
                            { itemId: "weavers-band", weight: 8, quantity: { min: 1, max: 1 } },
                            { itemId: "pet.tarantula.common", weight: 7, quantity: { min: 1, max: 1 } },
                        ],
                    },
                ],
            },
            {
                tier: "ruby",
                chance: 0.25,
                pools: [
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "brood-gland", weight: 1, quantity: { min: 6, max: 10 } },
                        ],
                    },
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "queens-fang", weight: 50, quantity: { min: 1, max: 1 } },
                            { itemId: "weavers-band", weight: 25, quantity: { min: 1, max: 1 } },
                            { itemId: "pet.tarantula.common", weight: 25, quantity: { min: 1, max: 1 } },
                        ],
                    },
                ],
            },
            {
                tier: "void",
                chance: 0.04,
                pools: [
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "brood-gland", weight: 1, quantity: { min: 10, max: 15 } },
                        ],
                    },
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "queens-fang", weight: 1, quantity: { min: 1, max: 2 } },
                        ],
                    },
                    {
                        rolls: { min: 1, max: 1 },
                        entries: [
                            { itemId: "weavers-band", weight: 60, quantity: { min: 1, max: 1 } },
                            { itemId: "pet.tarantula.common", weight: 40, quantity: { min: 1, max: 1 } },
                        ],
                    },
                ],
            },
        ],
    },
    leavesAfterWinning: true,
    coins: { min: 15, max: 30 },
    xp: 350,
} satisfies Enemy;
