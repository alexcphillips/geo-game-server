import type { FishingConfig } from "#geo/models";

export default {
    baseOdds: { eelChance: 0.05, baitSaveChance: 0, seaCreatureChance: 0.02 },
    rarityWeight: { common: 60, uncommon: 25, rare: 10, epic: 4, legendary: 1 },
    rarityDifficulty: { common: 1, uncommon: 1.2, rare: 1.5, epic: 1.8, legendary: 2.2 },
    rarityPower: { common: 0, uncommon: 4, rare: 12, epic: 24, legendary: 36 },
    // PLACEHOLDER until balancing: worm bait (Scent 1) is the baseline; Bloody Bait (3) doubles rarer bites.
    scentBoost: 0.5,
    // PLACEHOLDER until balancing: Frenzied water is worth a walk.
    activityBoost: { calm: 1, rippling: 1, active: 1.5, frenzied: 2.5 },
    likedBait: 3,
    timesOfDay: { dawn: 5, day: 8, dusk: 17, night: 20 },
    parTurns: { common: 4, uncommon: 4, rare: 6, epic: 8, legendary: 12 },
    sellValue: { common: 2, uncommon: 8, rare: 30, epic: 120, legendary: 480 },
    // PLACEHOLDER until balancing: `min` is the design doc's yield, `max` the luck on top.
    fillet: {
        bronze: { min: 2, max: 3 },
        silver: { min: 3, max: 4 },
        gold: { min: 5, max: 7 },
        ruby: { min: 8, max: 11 },
    },
    tuning: {
        zoneLow: 0.35,
        zoneHigh: 0.7,
        tierThresholds: { bronze: 2.5, silver: 4.5, gold: 7, ruby: 10 },
        maxTurns: 40,
    },
    // PLACEHOLDER: the Kraken is the only sea creature so far.
    seaCreatures: [{ enemyId: "kraken", weight: 1 }],
} satisfies FishingConfig;
