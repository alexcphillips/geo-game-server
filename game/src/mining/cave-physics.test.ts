import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MINING } from "../content";
import { SET_PIECE_LEGEND, type TileMaterial } from "../content/mining";
import type { CaveReader } from "./cave-chunks";
import { CaveEdit, tickPhysics, unsettledAround, type CavePoint } from "./cave-physics";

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

/** The edited cave's rows, drawn back in the legend. */
function draw(cave: CaveReader, width: number, height: number): string[] {
    const chars = Object.fromEntries(Object.entries(SET_PIECE_LEGEND).map(([char, meaning]) => [meaning, char]));
    return Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => chars[cave.tile(x, y)]).join(""));
}

const everywhere = (width: number, height: number): CavePoint[] => Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) }));

describe("cave physics", () => {
    it("drops loose tiles all the way, through water, which rises past them", () => {
        const cave = new CaveEdit(
            drawn(`
                #r#
                #s#
                #.#
                #~#
                ###
            `),
        );
        const tick = tickPhysics(cave, everywhere(3, 5), { x: 9, y: 9 }, 0);
        assert.deepEqual(draw(cave, 3, 5), ["#.#", "#~#", "#r#", "#s#", "###"]);
        assert.deepEqual(
            tick.moves.map((move) => [move.tile, move.from, move.to]),
            [
                ["sand", { x: 1, y: 1 }, { x: 1, y: 3 }],
                ["rubble", { x: 1, y: 0 }, { x: 1, y: 2 }],
            ],
        );
        assert.equal(tick.hit, 0);
    });

    it("stops a falling tile above the player, for a hit", () => {
        const cave = new CaveEdit(
            drawn(`
                #r#
                #.#
                #.#
                #.#
                ###
            `),
        );
        // The player is two tiles tall: it stops above their head.
        const tick = tickPhysics(cave, everywhere(3, 5), { x: 1, y: 3 }, 0);
        assert.deepEqual(draw(cave, 3, 5), ["#.#", "#r#", "#.#", "#.#", "###"]);
        assert.equal(tick.hit, MINING.run.physics.hit);
    });

    it("moves water a tile a tick toward a drop and down it, until it settles", () => {
        const cave = new CaveEdit(
            drawn(`
                ~..#
                #.##
                #.##
                ####
            `),
        );
        let tick = tickPhysics(cave, everywhere(4, 4), { x: 9, y: 9 }, 0);
        assert.deepEqual(draw(cave, 4, 4), [".~.#", "#.##", "#.##", "####"]);
        tick = tickPhysics(cave, tick.unsettled, { x: 9, y: 9 }, 1);
        assert.deepEqual(draw(cave, 4, 4), ["...#", "#~##", "#.##", "####"]);
        tick = tickPhysics(cave, tick.unsettled, { x: 9, y: 9 }, 2);
        assert.deepEqual(draw(cave, 4, 4), ["...#", "#.##", "#~##", "####"]);
        tick = tickPhysics(cave, tick.unsettled, { x: 9, y: 9 }, 3);
        assert.deepEqual(tick.moves, []);
        assert.deepEqual(tickPhysics(cave, tick.unsettled, { x: 9, y: 9 }, 4).unsettled, []);
    });

    it("lets water fall straight through planks, and rubble land on them", () => {
        const cave = new CaveEdit(
            drawn(`
                #~r#
                #==#
                #..#
                ####
            `),
        );
        tickPhysics(cave, everywhere(4, 4), { x: 9, y: 9 }, 0);
        assert.deepEqual(draw(cave, 4, 4), ["#.r#", "#==#", "#~.#", "####"]);
    });

    it("leaves a puddle on a flat floor", () => {
        const cave = new CaveEdit(
            drawn(`
                ~...
                ####
            `),
        );
        assert.deepEqual(tickPhysics(cave, everywhere(4, 2), { x: 9, y: 9 }, 0).moves, []);
    });

    it("leaves what nothing disturbed alone", () => {
        const base = drawn(`
            .r.
            ...
            ###
        `);
        const cave = new CaveEdit(base);
        const tick = tickPhysics(cave, [], { x: 1, y: 1 }, 0);
        assert.deepEqual(tick, { moves: [], hit: 0, unsettled: [] });
        assert.deepEqual(cave.edits(), []);
        // Digging next to it wakes it.
        const woken = tickPhysics(cave, unsettledAround([{ x: 0, y: 1 }]), { x: 2, y: 1 }, 0);
        assert.equal(woken.moves.length, 1);
        assert.deepEqual(cave.edits(), [
            { x: 1, y: 0, tile: "air" },
            { x: 1, y: 1, tile: "rubble" },
        ]);
    });

    it("looks only within reach of the player", () => {
        const { reach } = MINING.run.physics;
        const cave = new CaveEdit(drawn(`r\n.\n#`));
        assert.equal(tickPhysics(cave, [{ x: 0, y: 0 }], { x: reach + 1, y: 0 }, 0).moves.length, 0);
        assert.equal(tickPhysics(cave, [{ x: 0, y: 0 }], { x: reach, y: 0 }, 0).moves.length, 1);
    });
});
