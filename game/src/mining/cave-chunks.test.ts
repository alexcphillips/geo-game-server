import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT, MINING } from "../content";
import {
    applyChanges,
    bandAt,
    depositAt,
    generateChunk,
    isUnchanged,
    noChanges,
    recordEdits,
    regrow,
    setFixture,
    setPieceIn,
    setTile,
    takeDeposit,
    toCave,
    toChunk,
    type ChunkChanges,
} from "./cave-chunks";

const depths = CONTENT.caves["the-depths"]!;
const size = MINING.generation.chunkSize;

describe("cave chunks", () => {
    it("rebuilds the same chunk from the same seed, and a different one from another", () => {
        for (const [cx, cy] of [[0, 0], [-3, 2], [5, 7]] as const) {
            assert.deepEqual(generateChunk(depths, 42, cx, cy), generateChunk(depths, 42, cx, cy));
            assert.notDeepEqual(generateChunk(depths, 42, cx, cy).tiles, generateChunk(depths, 43, cx, cy).tiles);
        }
    });

    it("has no chunks above the top", () => {
        assert.throws(() => generateChunk(depths, 1, 0, -1), /above the cave/);
    });

    it("maps tiles to chunks and back, left of 0 too", () => {
        for (const [x, y] of [[0, 0], [-1, 0], [-size, 5], [size * 3 + 7, size * 2 - 1]] as const) {
            const { cx, cy, index } = toChunk(x, y);
            assert.ok(index >= 0 && index < size * size);
            assert.deepEqual(toCave(cx, cy, index), { x, y });
        }
        assert.deepEqual(toChunk(-1, 0), { cx: -1, cy: 0, index: size - 1 });
    });

    it("stamps the entrance at the top, its @ open at (0, 0), across the chunk line", () => {
        const entrance = CONTENT.setPieces[depths.entrance]!;
        for (const seed of [1, 2, 3]) {
            const right = generateChunk(depths, seed, 0, 0);
            const left = generateChunk(depths, seed, -1, 0);
            const at = (x: number, y: number) => {
                const { cx, index } = toChunk(x, y);
                return (cx === 0 ? right : left).tiles[index];
            };
            assert.equal(at(0, 0), "air");
            assert.equal(right.fixtures[toChunk(0, 1).index], "ladder", "the entrance's ladder comes with it");
            // Every tile the entrance draws (not `?`) is there, whichever chunk it falls in.
            entrance.tiles.forEach((tile, i) => {
                if (tile) assert.equal(at((i % entrance.width) - entrance.start!.x, Math.floor(i / entrance.width)), tile);
            });
        }
    });

    it("places set pieces inside their chunk, only as deep as each allows, never over the entrance", () => {
        const seen = new Set<string>();
        for (let cy = 0; cy < 4; cy++) {
            for (let cx = -15; cx < 15; cx++) {
                const placed = setPieceIn(depths, 9, cx, cy);
                if (!placed) continue;
                seen.add(placed.piece.id);
                const { piece, x, y } = placed;
                assert.ok(x >= cx * size && x + piece.width <= (cx + 1) * size, `${piece.id} fits across in ${cx},${cy}`);
                assert.ok(y >= cy * size && y + piece.height <= (cy + 1) * size, `${piece.id} fits down in ${cx},${cy}`);
                const entry = depths.setPieces.find((candidate) => candidate.id === piece.id)!;
                assert.ok(cy * size >= entry.fromDepth, `${piece.id} isn't above depth ${entry.fromDepth}`);
                assert.ok(!(cy === 0 && (cx === 0 || cx === -1)), "the entrance's chunks hold no other piece");

                const chunk = generateChunk(depths, 9, cx, cy);
                for (let row = 0; row < piece.height; row++) {
                    for (let column = 0; column < piece.width; column++) {
                        const drawn: number = placed.mirrored ? piece.width - 1 - column : column;
                        const want: string | null | undefined = piece.tiles[row * piece.width + drawn];
                        if (want) assert.equal(chunk.tiles[toChunk(x + column, y + row).index], want);
                    }
                }
            }
        }
        assert.deepEqual([...seen].sort(), depths.setPieces.map((entry) => entry.id).sort(), "every piece comes up somewhere");
    });

    it("opens no caverns near the entrance: only tunnels, so far less open space than farther out", () => {
        const { clearRadius } = MINING.generation.caverns;
        const entrance = CONTENT.setPieces[depths.entrance]!;
        const openShare = (near: boolean) => {
            let open = 0;
            let total = 0;
            for (const seed of [1, 2, 3, 4]) {
                for (let cy = 0; cy < 4; cy++) {
                    for (let cx = -4; cx < 4; cx++) {
                        generateChunk(depths, seed, cx, cy).tiles.forEach((tile, index) => {
                            const { x, y } = toCave(cx, cy, index);
                            if (y < entrance.height) return;
                            if (near !== Math.hypot(x, y) < clearRadius) return;
                            total += 1;
                            if (tile === "air" || tile === "water") open += 1;
                        });
                    }
                }
            }
            return open / total;
        };
        assert.ok(openShare(true) < openShare(false) / 2, `near ${openShare(true).toFixed(3)} vs far ${openShare(false).toFixed(3)}`);
    });

    it("keeps every band's tiles in its mix: plain rock round the ore", () => {
        const share = (cy: number, material: string) => {
            let count = 0;
            for (let cx = -4; cx < 4; cx++) count += generateChunk(depths, 5, cx, cy).tiles.filter((tile) => tile === material).length;
            return count / (8 * size * size);
        };
        assert.equal(bandAt(depths, 0).name, "Upper tunnels");
        assert.equal(bandAt(depths, 100).name, "Furnace deep");
        assert.ok(share(0, "rock") > 0.5 && share(4, "rock") > 0.5, "most of it is plain rock, at any depth");
        assert.ok(share(4, "ore") > share(0, "ore") * 0.5, "ore all the way down");
        assert.ok(share(0, "air") > 0.1, "there are caverns to find");
        assert.equal(share(0, "gas") + share(0, "ice"), 0, "The Depths has no gas or ice");
    });
});

describe("cave changes", () => {
    const generated = generateChunk(depths, 77, 1, 1);
    const rockIndex = generated.tiles.findIndex((tile) => tile !== "air");

    it("reapply over a rebuilt chunk, through JSON", () => {
        let changes = noChanges();
        changes = setTile(changes, generated, rockIndex, "air");
        changes = setFixture(changes, 3, "rope");
        changes = takeDeposit(changes, rockIndex, 5_000);
        const stored: ChunkChanges = JSON.parse(JSON.stringify(changes));

        const rebuilt = applyChanges(generateChunk(depths, 77, 1, 1), stored);
        assert.equal(rebuilt.tiles[rockIndex], "air");
        assert.equal(rebuilt.fixtures[3], "rope");
        assert.equal(rebuilt.tiles.filter((tile, i) => tile !== generated.tiles[i]).length, 1, "nothing else moved");
        assert.deepEqual(applyChanges(generated, undefined), generated);
    });

    it("forget a tile set back to what generation made", () => {
        const dug = setTile(noChanges(), generated, rockIndex, "air");
        const filled = setTile(dug, generated, rockIndex, generated.tiles[rockIndex]!);
        assert.ok(isUnchanged(filled));
        assert.ok(isUnchanged(setFixture(setFixture(noChanges(), 3, "ladder"), 3, null)));
    });

    it("record a play's edits chunk by chunk, over what was there, forgetting a tile put back", () => {
        const at = toCave(1, 1, rockIndex);
        const earlier = setFixture(noChanges(), 3, "rope");
        const neighbour = { x: at.x, y: 2 * size };
        const edited = recordEdits(depths, 77, [{ ...at, tile: "air" }, { x: neighbour.x, y: neighbour.y, fixture: "ladder" }], (cx, cy) => (cx === 1 && cy === 1 ? earlier : undefined), 0);
        assert.deepEqual(
            edited.map(({ cx, cy, changes }) => [cx, cy, changes]),
            [
                [1, 1, { tiles: { [rockIndex]: "air" }, fixtures: { 3: "rope" }, taken: {} }],
                [1, 2, { tiles: {}, fixtures: { [toChunk(neighbour.x, neighbour.y).index]: "ladder" }, taken: {} }],
            ],
        );
        assert.equal(edited[0]!.chunk.tiles[rockIndex], "air", "the chunk as it now reads, to cache");

        const back = recordEdits(depths, 77, [{ ...at, tile: generated.tiles[rockIndex]! }], () => edited[0]!.changes, 0);
        assert.deepEqual(back[0]!.changes.tiles, {});
    });

    it("regrow deposits whose time has come, refilling the tile and dropping a rope through it, and keep the rest", () => {
        let changes = takeDeposit(takeDeposit(noChanges(), 10, 1_000), 11, 9_000);
        changes = { ...changes, tiles: { 10: "air", 11: "air", 12: "air" }, fixtures: { 10: "rope", 12: "rope" } };
        const { changes: after, regrown } = regrow(JSON.parse(JSON.stringify(changes)), 5_000);
        assert.deepEqual(regrown, [10]);
        assert.deepEqual(after, { tiles: { 11: "air", 12: "air" }, fixtures: { 12: "rope" }, taken: { 11: 9_000 } });
        assert.equal(regrow(changes, 0).changes, changes, "nothing due: the same changes back");
    });

    it("never regrows a deposit under a rail or lift, or where planks were laid", () => {
        let changes = takeDeposit(takeDeposit(takeDeposit(noChanges(), 10, 1_000), 11, 1_000), 12, 1_000);
        changes = { ...changes, tiles: { 10: "air", 11: "air", 12: "platform" }, fixtures: { 10: "rail", 11: "lift" } };
        const { changes: after, regrown } = regrow(changes, 5_000);
        assert.deepEqual(regrown, []);
        assert.equal(after, changes);
    });

    it("records a deposit taken, to regrow its hours from now", () => {
        const at = toCave(1, 1, 40);
        const [edited] = recordEdits(depths, 77, [{ ...at, tile: "air", regrowHours: 2 }], () => undefined, 1_000);
        assert.deepEqual(edited!.changes.taken, { 40: 1_000 + 2 * 3_600_000 });
    });

    it("fixes what each ore tile holds by the seed, from its band's deposits", () => {
        const upper = new Set(bandAt(depths, 0).deposits.map((entry) => entry.itemId));
        const deep = new Set(bandAt(depths, 100).deposits.map((entry) => entry.itemId));
        const held = new Set<string>();
        for (let x = 0; x < 200; x++) {
            const itemId = depositAt(depths, 5, x, 3)!;
            assert.ok(upper.has(itemId));
            assert.equal(depositAt(depths, 5, x, 3), itemId);
            held.add(itemId);
            assert.ok(deep.has(depositAt(depths, 5, x, 150)!));
        }
        assert.equal(held.size, upper.size, "every deposit in the band turns up");
    });
});
