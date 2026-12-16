import type { CaveType } from "#geo/models";

// PLACEHOLDER: depths, exposure, mixes, weights and finds until the starter-card smoke run sets them.
export default {
    id: "the-depths",
    name: "The Depths",
    description: "Plain rock, water and rubble going down and down. It gets hotter the further you dig.",
    role: "Ores and general materials",
    exposure: "heat",
    bands: [
        {
            name: "Upper tunnels",
            fromDepth: 0,
            ore: 0.05,
            loose: 0.03,
            water: 0.1,
            deposits: [
                { itemId: "coal", weight: 6, xp: 4, quantity: { min: 1, max: 3 } },
                { itemId: "iron-ore", weight: 4, xp: 6, quantity: { min: 1, max: 2 } },
            ],
            finds: [
                {
                    itemId: "uncut-geode",
                    chance: 0.03,
                    opens: [{ rolls: { min: 1, max: 2 }, entries: [{ itemId: "gold-ore", weight: 4, quantity: { min: 2, max: 4 } }, { itemId: "ruby", weight: 1, quantity: { min: 1, max: 1 } }] }],
                },
            ],
        },
        {
            name: "Warm galleries",
            fromDepth: 40,
            exposure: 1,
            ore: 0.05,
            loose: 0.05,
            water: 0.2,
            deposits: [
                { itemId: "iron-ore", weight: 5, xp: 6, quantity: { min: 1, max: 3 } },
                { itemId: "coal", weight: 3, xp: 4, quantity: { min: 2, max: 4 } },
                { itemId: "gold-ore", weight: 2, xp: 10, tier: 2, quantity: { min: 1, max: 1 } },
            ],
            finds: [
                {
                    itemId: "uncut-geode",
                    chance: 0.05,
                    opens: [{ rolls: { min: 1, max: 2 }, entries: [{ itemId: "ruby", weight: 2, quantity: { min: 1, max: 2 } }, { itemId: "titanium-ore", weight: 1, quantity: { min: 1, max: 2 } }] }],
                },
            ],
        },
        {
            name: "Furnace deep",
            fromDepth: 100,
            exposure: 2,
            ore: 0.06,
            loose: 0.06,
            water: 0.05,
            deposits: [
                { itemId: "gold-ore", weight: 4, xp: 10, tier: 2, quantity: { min: 1, max: 2 } },
                { itemId: "titanium-ore", weight: 2, xp: 16, tier: 3, quantity: { min: 1, max: 1 } },
                { itemId: "ruby", weight: 1, xp: 20, tier: 3, quantity: { min: 1, max: 1 }, regrowHours: 72 },
            ],
            finds: [
                {
                    itemId: "uncut-geode",
                    chance: 0.08,
                    opens: [{ rolls: { min: 2, max: 3 }, entries: [{ itemId: "ruby", weight: 3, quantity: { min: 1, max: 3 } }, { itemId: "titanium-ore", weight: 2, quantity: { min: 2, max: 3 } }] }],
                },
            ],
        },
    ],
    entrance: "depths-entrance",
    setPieces: [
        { id: "ore-pocket", weight: 3, fromDepth: 0 },
        { id: "rubble-fall", weight: 2, fromDepth: 10 },
        { id: "flooded-chamber", weight: 2, fromDepth: 20 },
    ],
    // PLACEHOLDER: depths and loot, until a balance pass.
    depthChests: [
        {
            depth: 15,
            pools: [
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "iron-ore", weight: 1, quantity: { min: 8, max: 12 } },
                        { itemId: "coal", weight: 1, quantity: { min: 10, max: 14 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "gold-ore", weight: 1, quantity: { min: 2, max: 4 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "lamp-oil", weight: 2, quantity: { min: 3, max: 5 } },
                        { itemId: "torch", weight: 2, quantity: { min: 5, max: 8 } },
                        { itemId: "rope", weight: 1, quantity: { min: 3, max: 4 } },
                    ],
                },
            ],
        },
        {
            depth: 30,
            pools: [
                {
                    rolls: { min: 2, max: 2 },
                    entries: [
                        { itemId: "iron-ore", weight: 1, quantity: { min: 10, max: 14 } },
                        { itemId: "coal", weight: 1, quantity: { min: 10, max: 14 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "gold-ore", weight: 3, quantity: { min: 4, max: 6 } },
                        { itemId: "ruby", weight: 1, quantity: { min: 1, max: 1 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "lamp-oil", weight: 2, quantity: { min: 5, max: 8 } },
                        { itemId: "torch", weight: 2, quantity: { min: 8, max: 10 } },
                        { itemId: "ladder", weight: 1, quantity: { min: 1, max: 2 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "card.sample-core", weight: 2, quantity: { min: 1, max: 1 } },
                        { itemId: "card.trace-the-vein", weight: 1, quantity: { min: 1, max: 1 } },
                        { itemId: "card.long-drive", weight: 1, quantity: { min: 1, max: 1 } },
                    ],
                },
            ],
        },
        {
            depth: 50,
            pools: [
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "gold-ore", weight: 1, quantity: { min: 6, max: 9 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "ruby", weight: 2, quantity: { min: 1, max: 2 } },
                        { itemId: "titanium-ore", weight: 1, quantity: { min: 2, max: 3 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 2 },
                    entries: [
                        { itemId: "ladder", weight: 2, quantity: { min: 2, max: 3 } },
                        { itemId: "minecart-rail", weight: 1, quantity: { min: 1, max: 2 } },
                        { itemId: "demolition-charge", weight: 1, quantity: { min: 1, max: 2 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "card.pry-the-seam", weight: 1, quantity: { min: 1, max: 1 } },
                        { itemId: "card.breach", weight: 1, quantity: { min: 1, max: 1 } },
                        { itemId: "card.bring-down-the-roof", weight: 1, quantity: { min: 1, max: 1 } },
                    ],
                },
            ],
        },
        {
            depth: 75,
            pools: [
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "gold-ore", weight: 1, quantity: { min: 8, max: 12 } },
                    ],
                },
                {
                    rolls: { min: 2, max: 2 },
                    entries: [
                        { itemId: "ruby", weight: 2, quantity: { min: 2, max: 3 } },
                        { itemId: "titanium-ore", weight: 1, quantity: { min: 3, max: 4 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 2 },
                    entries: [
                        { itemId: "minecart-rail", weight: 2, quantity: { min: 2, max: 3 } },
                        { itemId: "lift-kit", weight: 1, quantity: { min: 1, max: 1 } },
                        { itemId: "precision-charge", weight: 1, quantity: { min: 1, max: 2 } },
                    ],
                },
            ],
        },
        {
            depth: 100,
            pools: [
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "ruby", weight: 1, quantity: { min: 4, max: 6 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "titanium-ore", weight: 1, quantity: { min: 6, max: 8 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "gold-ore", weight: 1, quantity: { min: 12, max: 16 } },
                    ],
                },
                {
                    rolls: { min: 1, max: 1 },
                    entries: [
                        { itemId: "card.sift-the-seam", weight: 1, quantity: { min: 1, max: 1 } },
                        { itemId: "lift-kit", weight: 1, quantity: { min: 2, max: 2 } },
                    ],
                },
            ],
        },
    ],
} satisfies CaveType;
