import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MINING } from "../content";
import { SET_PIECE_LEGEND, type TileMaterial } from "../content/mining";
import type { CaveReader } from "./cave-chunks";
import { CaveKnowledge, decodeSeen, encodeSeen, inLamp, lampLight } from "./cave-knowledge";

/** A cave drawn in the set-piece legend, its top-left at (0, 0); everything off the drawing is bedrock. */
function drawn(map: string): CaveReader {
    const rows = map
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    return {
        tile: (x, y) => ((SET_PIECE_LEGEND as Record<string, string>)[rows[y]?.[x] ?? "B"] ?? "bedrock") as TileMaterial,
        fixture: () => null,
        deposit: () => null,
        chunk: () => {
            throw new Error("not used");
        },
    };
}

const keys = (points: { x: number; y: number }[]) => new Set(points.map(({ x, y }) => `${x},${y}`));

describe("the lamp", () => {
    it("lights the open space joined to the player and the rock facing it; ore buried in reach glints", () => {
        const cave = drawn(`
            #####o###
            #...#.##o
            ##o######
        `);
        const { lit, glints } = lampLight(cave, { x: 1, y: 1 });
        const seen = keys(lit);
        for (const tile of ["1,1", "2,1", "3,1", "4,1", "0,0", "4,2", "2,2"]) assert.ok(seen.has(tile), `lights ${tile}`);
        assert.ok(!seen.has("5,1"), "nothing past a wall");
        assert.ok(!seen.has("5,0"));
        assert.ok(lit.every((point) => point.y >= 0), "never above the cave");
        // (2, 2) faces lit space, so it's known; (5, 0) is buried, so it glints; (8, 1) is past the lamp.
        assert.deepEqual(glints, [{ x: 5, y: 0 }]);
    });

    it("reaches as far as a radius footprint does", () => {
        const { radius } = MINING.run.lamp;
        assert.ok(inLamp({ x: 0, y: 0 }, { x: radius, y: 0 }));
        assert.ok(!inLamp({ x: 0, y: 0 }, { x: radius, y: radius }));
    });
});

describe("cave knowledge", () => {
    it("remembers tiles by chunk, hands back the chunks it learned in, and reads them back", () => {
        const size = MINING.generation.chunkSize;
        const knowledge = new CaveKnowledge(() => undefined);
        assert.equal(knowledge.isKnown(3, 4), false);
        assert.equal(knowledge.isKnown(3, -1), true, "above the cave is bedrock");
        assert.equal(knowledge.learn([{ x: 3, y: 4 }, { x: -1, y: size }, { x: 3, y: 4 }, { x: 0, y: -2 }]), 2);
        assert.equal(knowledge.isKnown(3, 4), true);

        const changed = knowledge.changedChunks();
        assert.deepEqual(
            changed.map(({ cx, cy }) => [cx, cy]),
            [
                [0, 0],
                [-1, 1],
            ],
        );
        const stored = new Map(changed.map(({ cx, cy, seen }) => [`${cx},${cy}`, seen]));
        const again = new CaveKnowledge((cx, cy) => stored.get(`${cx},${cy}`));
        assert.equal(again.isKnown(3, 4), true);
        assert.equal(again.isKnown(-1, size), true);
        assert.equal(again.isKnown(4, 4), false);
        assert.deepEqual(again.changedChunks(), [], "reading learns nothing");
    });

    it("stores a chunk's bits as base64 and back", () => {
        const mask = new Uint8Array((MINING.generation.chunkSize * MINING.generation.chunkSize) / 8);
        mask[0] = 0b101;
        mask[mask.length - 1] = 255;
        assert.deepEqual(decodeSeen(encodeSeen(mask)), mask);
    });
});
