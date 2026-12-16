import type { WardrobeConfig } from "#geo/models";

// PLACEHOLDER prices: guesses until the economy is balanced.
export default {
    // The starter kit fills four (Combat, Fishing, Foraging, Mining); one is free to save into.
    startingSlots: 5,
    maxSlots: 9,
    // 5,000 for the 5th slot, 10,000 for the 6th, ... 25,000 for the 9th.
    slotCost: { first: 5_000, step: 5_000 },
} satisfies WardrobeConfig;
