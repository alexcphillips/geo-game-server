import type { CurationConfig } from "#geo/models";

const pool = (entries: [string, number, number, number][]) => ({
    rolls: { min: 1, max: 1 },
    entries: entries.map(([itemId, weight, min, max]) => ({ itemId, weight, quantity: { min, max } })),
});

// PLACEHOLDER: XP and every chest's contents, until a balance pass. The
// milestones are pieces of gear logged; there are about 40 to log so far.
export default {
    xp: { common: 20, uncommon: 50, rare: 120, epic: 300, legendary: 800 },
    milestones: [
        {
            logged: 5,
            offers: [{ tier: "plain", chance: 1, pools: [pool([["gold-ore", 3, 3, 6], ["uncut-geode", 2, 1, 2], ["burl-wood", 1, 1, 1]])] }],
        },
        {
            logged: 10,
            offers: [
                { tier: "plain", chance: 1, pools: [pool([["gold-ore", 3, 5, 8], ["uncut-geode", 2, 2, 3], ["ruby", 1, 1, 1]])] },
                { tier: "gold", chance: 1, pools: [pool([["fire-gem", 1, 1, 1], ["frost-orb", 1, 1, 1], ["sunstone", 1, 1, 1]])] },
            ],
        },
        {
            logged: 20,
            offers: [
                { tier: "plain", chance: 1, pools: [pool([["ruby", 2, 1, 2], ["titanium-ore", 2, 3, 5], ["stardust", 1, 1, 2]])] },
                { tier: "gold", chance: 1, pools: [pool([["holy-sigil", 1, 1, 1], ["skull-ring", 1, 1, 1], ["diamond-band", 1, 1, 1]])] },
            ],
        },
        {
            logged: 30,
            offers: [
                { tier: "plain", chance: 1, pools: [pool([["titanium-ore", 2, 5, 8], ["veil-shard", 1, 1, 2], ["stardust", 2, 2, 3]])] },
                { tier: "ruby", chance: 1, pools: [pool([["emerald-collar", 1, 1, 1], ["deep-anchor", 1, 1, 1], ["totem-of-the-deep", 1, 1, 1]])] },
            ],
        },
        {
            logged: 40,
            offers: [
                { tier: "plain", chance: 1, pools: [pool([["veil-shard", 2, 2, 3], ["stardust", 2, 3, 5], ["isotope", 1, 1, 1]])] },
                { tier: "ruby", chance: 1, pools: [pool([["pendant-of-ages", 1, 1, 1], ["emerald-collar", 1, 1, 1]])] },
            ],
        },
    ],
} satisfies CurationConfig;
