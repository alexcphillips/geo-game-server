import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSetPiece } from "./build";
import { CONTENT, GAME_CONFIG, checkContent } from "./index";
import type { GameContent } from "./content.types";
import type { GameConfig } from "./index";

describe("mining content", () => {
    it("loads The Depths, its bands deepening from 0", () => {
        const depths = CONTENT.caves["the-depths"];
        assert.ok(depths);
        assert.equal(depths.bands[0]?.fromDepth, 0);
        assert.equal(depths.bands[0]?.exposure, 0, "exposure defaults to 0");
        assert.equal(depths.bands[0]?.deposits.find((entry) => entry.itemId === "coal")?.tier, 1, "an ore's tier defaults to 1");
        assert.equal(depths.entrance, "depths-entrance");
    });

    it("parses set pieces: ? keeps the noise, @ opens the start, mirror defaults on", () => {
        const entrance = CONTENT.setPieces["depths-entrance"]!;
        assert.equal(entrance.width, 11);
        assert.deepEqual(entrance.start, { x: 5, y: 0 });
        assert.equal(entrance.tiles[5], "air");
        assert.ok(entrance.ladders.includes(entrance.width + 5), "H is a ladder in open space");
        assert.equal(entrance.tiles[entrance.width + 5], "air");
        assert.equal(entrance.tiles[0], null);
        assert.equal(entrance.mirror, false);
        assert.equal(CONTENT.setPieces["ore-pocket"]?.mirror, true);
    });

    it("reports set pieces drawn wrong and caves using them wrong", () => {
        const depths = CONTENT.caves["the-depths"]!;
        const broken: GameContent = {
            ...CONTENT,
            setPieces: {
                ...CONTENT.setPieces,
                "no-start": parseSetPiece("no-start", "No start", "#..#\n#..#", true),
                ragged: parseSetPiece("ragged", "Ragged", "#..#\n#.#", true),
                scribble: parseSetPiece("scribble", "Scribble", "#xz#", true),
                huge: parseSetPiece("huge", "Huge", "#".repeat(GAME_CONFIG.mining.generation.chunkSize + 1), true),
                "with-start": parseSetPiece("with-start", "With start", ".@.", true),
            },
            caves: {
                ...CONTENT.caves,
                "the-depths": {
                    ...depths,
                    entrance: "no-start",
                    setPieces: [
                        { id: "with-start", weight: 1, fromDepth: 0 },
                        { id: "missing", weight: 1, fromDepth: 0 },
                    ],
                },
            },
        };
        const problems = checkContent(broken, GAME_CONFIG);
        const has = (problem: string) => assert.ok(problems.includes(problem), problems.join("\n"));
        has('Cave "the-depths": entrance "no-start" needs an @ on its top line');
        has('Cave "the-depths" set piece "with-start" has an @, which only an entrance may have');
        has('Cave "the-depths" uses unknown set piece "missing"');
        has('Set piece "ragged": line 2 is 3 wide, not 4 like the widest');
        has('Set piece "scribble": "x", "z" not in the legend (data/set-pieces/README.md)');
        const size = GAME_CONFIG.mining.generation.chunkSize;
        has(`Set piece "huge" is ${size + 1}×1, bigger than a ${size}×${size} chunk`);
    });

    it("builds supplies as consumables carrying their kind", () => {
        const charge = CONTENT.items["demolition-charge"];
        assert.ok(charge?.kind === "consumable");
        assert.deepEqual(charge.supply, { kind: "charge", capability: "demolition", noise: 3 });
        assert.deepEqual(charge.stats?.[0], { label: "Breaks", value: "Demolition Charge" });
    });

    it("reports a card digging two ways, a cave giving a non-mining item, and a solid tile with no hardness", () => {
        const depths = CONTENT.caves["the-depths"]!;
        const [upper, ...rest] = depths.bands;
        const broken: GameContent = {
            ...CONTENT,
            miningCards: {
                ...CONTENT.miningCards,
                breach: { ...CONTENT.miningCards.breach!, dig: "pick" },
                "steady-strike": { ...CONTENT.miningCards["steady-strike"]!, footprint: { shape: "self" } },
            },
            caves: { ...CONTENT.caves, "the-depths": { ...depths, bands: [{ ...upper!, deposits: [{ itemId: "carrot", weight: 1, xp: 1, tier: 9, quantity: { min: 1, max: 1 } }] }, ...rest] } },
        };
        const config: GameConfig = {
            ...GAME_CONFIG,
            mining: { ...GAME_CONFIG.mining, tiles: { ...GAME_CONFIG.mining.tiles, ice: { name: "Ice", solid: false, loose: true, unbreakable: false, physics: "still" } } },
        };
        const problems = checkContent(broken, config);
        const has = (problem: string) => assert.ok(problems.includes(problem), problems.join("\n"));
        has('Mining card "breach": uses a charge, so the charge decides what it breaks; drop dig');
        has('Mining card "steady-strike" digs, so it needs a footprint other than self');
        has('Cave "the-depths" band "Upper tunnels" uses "carrot", which isn\'t a mining material');
        has('config/mining.ts tile "ice": only a solid tile can be loose');
        has('Cave "the-depths" band "Upper tunnels" deposit "carrot": tier 9 is more than any capability breaks (3)');
    });

    it("reports a mining card with no mine block, one that does nothing, and only, fortune or leaves without a dig", () => {
        const { "echo-survey": _gone, ...rest } = CONTENT.miningCards;
        const idle = { ...CONTENT.miningCards["catch-your-breath"]!, ease: 0 };
        const broken: GameContent = {
            ...CONTENT,
            miningCards: {
                ...rest,
                "catch-your-breath": idle,
                "trim-the-lamp": { ...CONTENT.miningCards["trim-the-lamp"]!, fortune: 50 },
                "pry-the-seam": { ...CONTENT.miningCards["pry-the-seam"]!, leaves: "rubble" },
            },
        };
        const problems = checkContent(broken, GAME_CONFIG);
        const has = (problem: string) => assert.ok(problems.includes(problem), problems.join("\n"));
        has('Mining card "echo-survey" needs a mine block');
        has('Mining card "catch-your-breath" does nothing: give it a dig, uses, reveal or ease');
        has('Mining card "trim-the-lamp": only, fortune and leaves need a dig');
        has('Mining card "pry-the-seam": a collapse leaves ore, so it can\'t dig only ore');
    });

    it("loads pickaxes as main-hand gear, and reports one past the pick cap and a cap past the strongest charge", () => {
        const pickaxe = CONTENT.items["steel-pickaxe"];
        assert.ok(pickaxe?.kind === "equipment");
        assert.equal(pickaxe.slot, "mainHand");
        assert.deepEqual(pickaxe.pickaxe, { tier: 2 });
        assert.deepEqual(pickaxe.stats?.[0], { label: "Pick tier", value: "2" });

        const broken: GameContent = {
            ...CONTENT,
            items: { ...CONTENT.items, "steel-pickaxe": { ...pickaxe, pickaxe: { tier: 4 } } },
        };
        let problems = checkContent(broken, GAME_CONFIG);
        assert.ok(problems.includes('Pickaxe "steel-pickaxe": tier 4 is over capability "pick" breaks (3)'), problems.join("\n"));

        const { capabilities } = GAME_CONFIG.mining;
        const config: GameConfig = { ...GAME_CONFIG, mining: { ...GAME_CONFIG.mining, capabilities: { ...capabilities, pick: { ...capabilities.pick, breaks: 4 } } } };
        problems = checkContent(CONTENT, config);
        assert.ok(
            problems.includes('config/mining.ts capability "pick" breaks 4: pickaxes can\'t outdo the strongest charge (3)'),
            problems.join("\n"),
        );
    });
});
