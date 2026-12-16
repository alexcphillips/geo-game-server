import type { MiningConfig } from "#geo/models";

// PLACEHOLDER: generation and Run numbers are first guesses until the starter-card smoke run.
export default {
    tiles: {
        air: { name: "Open space", solid: false, physics: "still" },
        rock: { name: "Rock", solid: true, physics: "still" },
        bedrock: { name: "Bedrock", solid: true, unbreakable: true, physics: "still" },
        rubble: { name: "Rubble", solid: true, loose: true, physics: "falls" },
        sand: { name: "Sand", solid: true, loose: true, physics: "falls" },
        water: { name: "Water", solid: false, physics: "flows" },
        gas: { name: "Poison gas", solid: false, physics: "sinks" },
        ice: { name: "Ice", solid: true, physics: "still" },
        ore: { name: "Ore", solid: true, physics: "still" },
        platform: { name: "Platform", solid: false, physics: "still" },
    },
    capabilities: {
        // breaks: the toughest ore tier it takes (0: loose rubble and sand only); every other method breaks any rock.
        clear: { name: "Clear Rubble", description: "Bare hands: loose rubble and sand only.", breaks: 0 },
        // For pick, the highest tier a pickaxe may have; a pick card breaks ore up to the held pickaxe's tier.
        pick: { name: "Mining Pick", description: "Breaks any rock, and ore up to your pickaxe's tier.", breaks: 3 },
        demolition: { name: "Demolition Charge", description: "Blasts open rock, and ore up to tier 2 with it. Loud.", breaks: 2 },
        precision: { name: "Precision Charge", description: "Blasts open rock and leaves the ore in it whole.", breaks: 2, spares: true },
        resonant: { name: "Resonant Excavator", description: "Breaks any rock, and ore up to tier 3.", breaks: 3 },
    },
    exposure: {
        heat: { name: "Heat", description: "Builds the deeper you go." },
        cold: { name: "Cold", description: "Builds in frozen caverns." },
        gas: { name: "Gas", description: "Builds while you breathe poison gas." },
    },
    generation: {
        chunkSize: 32,
        caverns: { scale: 18, share: 0.12, clearRadius: 24, fadeTiles: 24 },
        tunnels: { scale: 28, share: 0.07 },
        patches: { ore: 2.5, loose: 5, water: 6 },
        setPieceChance: 0.35,
    },
    run: {
        startLight: 200,
        light: { move: 1, build: 2 },
        ride: { maxTiles: 2000 },
        fall: { safeTiles: 3, damagePerTile: 4 },
        pathSearchTiles: 4000,
        view: { width: 41, height: 25 },
        walkUp: { tiles: 10 },
        lamp: { radius: 6 },
        torch: { radius: 4 },
        physics: { reach: 24, maxUnsettled: 512, hit: 6 },
        exposure: { max: 40, recover: 1, inGas: 3, hpAtMax: 5 },
        dark: { hpPerTile: 2 },
        pack: { capacity: 40 },
        regrowHours: 24,
    },
} satisfies MiningConfig;
