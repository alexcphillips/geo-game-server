import { CONTENT, MINING } from "../content";
import type { CaveBandDef, CaveDef, FixtureKind, SetPieceDef, TileMaterial, TransportKind } from "../content/mining";
import { createRng } from "../engine/rng";
import type { TileEdit } from "./cave-physics";
import { field, hash } from "./noise";

/**
 * A cave's rock, chunk by chunk. A cave is endless sideways and downward;
 * x runs left to right through 0 at the entrance, y is depth in tiles, 0 at
 * the top (nothing is above it). Chunks are `chunkSize` square
 * (`config/mining.ts` `generation`), keyed by chunk coordinates.
 *
 * A chunk is rebuilt from (cave seed, chunk coordinates) every time, so only
 * what the player changed is stored (`ChunkChanges`), and storage grows with
 * what they've done, not with how far they've gone. The noise is a function
 * of the tile's own coordinates, so chunks line up without knowing about each
 * other; a set piece stays inside its chunk, except the entrance, which sits
 * at a fixed place every chunk can check.
 *
 * Each tile, first match wins: the entrance piece, the chunk's set piece,
 * then the noise. A piece's ladders (`H`) come with it. Noise opens caverns
 * (none near the entrance, fading in past it) and winding tunnels, puts
 * puddles on open floors, and fills the rock from the band's mix: ore, then
 * loose (rubble or sand), else plain rock.
 */

/** A rope, ladder, rail, lift or torch left in place. */
export type Fixture = FixtureKind;

/** Rails and lifts: the tiles under them never regrow. */
export const isTransport = (fixture: Fixture | null | undefined): fixture is TransportKind => fixture === "rail" || fixture === "lift";

/** Something the player can hold on to: any fixture but a torch. */
export const isHold = (fixture: Fixture | null | undefined): boolean => !!fixture && fixture !== "torch";

/** One chunk's tiles, row by row (`index = y × chunkSize + x`, local). */
export type CaveChunk = { cx: number; cy: number; tiles: TileMaterial[]; fixtures: Record<number, Fixture> };

/**
 * What a player changed in one chunk, by local tile index; JSON-safe. Kept
 * as small as it can be: a tile set back to what generation made is dropped.
 */
export type ChunkChanges = {
    /** Tiles that differ from generation: dug out, flooded, fallen into. */
    tiles: Record<number, TileMaterial>;
    /** Ropes, ladders, rails and lifts placed. */
    fixtures: Record<number, Fixture>;
    /** Deposits taken, and when (epoch ms) each regrows. */
    taken: Record<number, number>;
};

/** Every changed chunk in one player's cave, by `chunkKey`. */
export type CaveChanges = Record<string, ChunkChanges>;

const generation = () => MINING.generation;

const HOUR_MS = 3_600_000;

export const chunkKey = (cx: number, cy: number) => `${cx},${cy}`;

/** The chunk a tile is in, and its index there. */
export function toChunk(x: number, y: number): { cx: number; cy: number; index: number } {
    const size = generation().chunkSize;
    const cx = Math.floor(x / size);
    const cy = Math.floor(y / size);
    return { cx, cy, index: (y - cy * size) * size + (x - cx * size) };
}

/** A chunk's tile back in cave coordinates. */
export function toCave(cx: number, cy: number, index: number): { x: number; y: number } {
    const size = generation().chunkSize;
    return { x: cx * size + (index % size), y: cy * size + Math.floor(index / size) };
}

/** The band a depth is in: the deepest that starts at or above it. */
export function bandAt(cave: CaveDef, depth: number): CaveBandDef {
    let band = cave.bands[0]!;
    for (const next of cave.bands) if (next.fromDepth <= depth) band = next;
    return band;
}

// Each kind of noise gets its own seed from the cave's, so they don't move together.
const SALTS = { caverns: 1, tunnels: 2, ore: 3, loose: 4, looseKind: 5, water: 7, setPiece: 8, deposit: 9 } as const;
type Seeds = Record<keyof typeof SALTS, number>;

function seedsFor(caveSeed: number): Seeds {
    const entries = Object.entries(SALTS).map(([name, salt]) => [name, hash(caveSeed, salt, 0)]);
    return Object.fromEntries(entries) as Seeds;
}

/** The share of tiles caverns open at (x, y): none near the entrance, fading in to the full share. */
function cavernShare(x: number, y: number): number {
    const { share, clearRadius, fadeTiles } = generation().caverns;
    const past = Math.hypot(x, y) - clearRadius;
    if (past <= 0) return 0;
    return fadeTiles > 0 ? share * Math.min(1, past / fadeTiles) : share;
}

function isOpen(seeds: Seeds, x: number, y: number): boolean {
    const { caverns, tunnels } = generation();
    if (field(seeds.caverns, x, y, caverns.scale) >= 1 - cavernShare(x, y)) return true;
    // A tunnel follows the noise's middle contour, which winds without ending.
    return Math.abs(field(seeds.tunnels, x, y, tunnels.scale) - 0.5) < tunnels.share / 2;
}

function noiseTile(seeds: Seeds, band: CaveBandDef, x: number, y: number): TileMaterial {
    const { patches } = generation();
    if (isOpen(seeds, x, y)) {
        const floor = !isOpen(seeds, x, y + 1);
        return floor && field(seeds.water, x, y, patches.water) < band.water ? "water" : "air";
    }
    if (field(seeds.ore, x, y, patches.ore) >= 1 - band.ore) return "ore";
    if (field(seeds.loose, x, y, patches.loose) >= 1 - band.loose) return field(seeds.looseKind, x, y, patches.loose * 3) < 0.5 ? "rubble" : "sand";
    return "rock";
}

/**
 * What ore at (x, y) holds: a weighted pick from its band's deposits, fixed
 * by the cave's seed, so prospecting can tell it before it's mined and a
 * regrown deposit is the same again. Null where the band has none. How much
 * it gives is rolled when it's mined.
 */
export function depositAt(cave: CaveDef, caveSeed: number, x: number, y: number): string | null {
    const { deposits } = bandAt(cave, y);
    const total = deposits.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = (hash(seedsFor(caveSeed).deposit, x, y) / 4_294_967_296) * total;
    return deposits.find((entry) => (roll -= entry.weight) < 0)?.itemId ?? null;
}

/** A set piece placed in the cave: its top-left tile, and whether it's flipped. */
export type Placement = { piece: SetPieceDef; x: number; y: number; mirrored: boolean };

function entrancePlacement(cave: CaveDef): Placement {
    const piece = CONTENT.setPieces[cave.entrance]!;
    return { piece, x: -(piece.start?.x ?? 0), y: 0, mirrored: false };
}

function overlaps(placement: Placement, cx: number, cy: number): boolean {
    const size = generation().chunkSize;
    const { piece, x, y } = placement;
    return x < (cx + 1) * size && x + piece.width > cx * size && y < (cy + 1) * size && y + piece.height > cy * size;
}

/** The set piece a chunk holds, if it rolls one: a weighted pick among those allowed this deep, anywhere inside the chunk. */
function chunkPlacement(cave: CaveDef, seeds: Seeds, cx: number, cy: number, entrance: Placement): Placement | null {
    const { chunkSize: size, setPieceChance } = generation();
    if (overlaps(entrance, cx, cy)) return null;
    const rng = createRng(hash(seeds.setPiece, cx, cy));
    if (!rng.chance(setPieceChance)) return null;
    const allowed = cave.setPieces.filter((entry) => entry.fromDepth <= cy * size);
    let roll = rng.next() * allowed.reduce((sum, entry) => sum + entry.weight, 0);
    const entry = allowed.find((candidate) => (roll -= candidate.weight) < 0);
    const piece = entry && CONTENT.setPieces[entry.id];
    if (!piece) return null;
    return {
        piece,
        x: cx * size + Math.floor(rng.next() * (size - piece.width + 1)),
        y: cy * size + Math.floor(rng.next() * (size - piece.height + 1)),
        mirrored: piece.mirror && rng.chance(0.5),
    };
}

/** The set piece generation puts in a chunk, if any (the entrance aside). */
export function setPieceIn(cave: CaveDef, caveSeed: number, cx: number, cy: number): Placement | null {
    return chunkPlacement(cave, seedsFor(caveSeed), cx, cy, entrancePlacement(cave));
}

/** What a placed piece puts at a tile, and whether it's drawn a ladder there; null = outside it, or a `?`. */
function stampAt(placement: Placement | null, x: number, y: number): { tile: TileMaterial; ladder: boolean } | null {
    if (!placement) return null;
    const { piece } = placement;
    const column = x - placement.x;
    const row = y - placement.y;
    if (column < 0 || row < 0 || column >= piece.width || row >= piece.height) return null;
    const index = row * piece.width + (placement.mirrored ? piece.width - 1 - column : column);
    const tile = piece.tiles[index];
    return tile ? { tile, ladder: piece.ladders.includes(index) } : null;
}

/** A chunk as generation makes it, before the player's changes. */
export function generateChunk(cave: CaveDef, caveSeed: number, cx: number, cy: number): CaveChunk {
    if (cy < 0) throw new Error(`Chunk ${chunkKey(cx, cy)} is above the cave`);
    const size = generation().chunkSize;
    const seeds = seedsFor(caveSeed);
    const entrance = entrancePlacement(cave);
    const placed = chunkPlacement(cave, seeds, cx, cy, entrance);
    const tiles: TileMaterial[] = [];
    const fixtures: Record<number, Fixture> = {};
    for (let row = 0; row < size; row++) {
        const y = cy * size + row;
        const band = bandAt(cave, y);
        for (let column = 0; column < size; column++) {
            const x = cx * size + column;
            const stamped = stampAt(entrance, x, y) ?? stampAt(placed, x, y);
            if (stamped?.ladder) fixtures[tiles.length] = "ladder";
            tiles.push(stamped?.tile ?? noiseTile(seeds, band, x, y));
        }
    }
    return { cx, cy, tiles, fixtures };
}

export const noChanges = (): ChunkChanges => ({ tiles: {}, fixtures: {}, taken: {} });

/** A generated chunk as the player left it. */
export function applyChanges(chunk: CaveChunk, changes: ChunkChanges | undefined): CaveChunk {
    if (!changes) return chunk;
    const tiles = [...chunk.tiles];
    for (const [index, material] of Object.entries(changes.tiles)) tiles[Number(index)] = material;
    return { ...chunk, tiles, fixtures: { ...chunk.fixtures, ...changes.fixtures } };
}

/** Records a tile becoming `material`. Set back to what `generated` has, it's forgotten. */
export function setTile(changes: ChunkChanges, generated: CaveChunk, index: number, material: TileMaterial): ChunkChanges {
    const tiles = { ...changes.tiles };
    if (generated.tiles[index] === material) delete tiles[index];
    else tiles[index] = material;
    return { ...changes, tiles };
}

/** Records a rope or ladder placed, or one taken down (`null`). */
export function setFixture(changes: ChunkChanges, index: number, fixture: Fixture | null): ChunkChanges {
    const fixtures = { ...changes.fixtures };
    if (fixture) fixtures[index] = fixture;
    else delete fixtures[index];
    return { ...changes, fixtures };
}

/** Records a deposit taken, regrowing at `regrowsAt` (epoch ms). */
export function takeDeposit(changes: ChunkChanges, index: number, regrowsAt: number): ChunkChanges {
    return { ...changes, taken: { ...changes.taken, [index]: regrowsAt } };
}

/**
 * Deposits whose time has come, dropped from `taken`, each refilling its own
 * tile as generation made it (ore: only ore is ever taken), even in a dug
 * tunnel; a rope or ladder hung through it goes. A tile under a rail or lift,
 * or with a platform built in it, never regrows: it waits in `taken`, due,
 * for as long as that stays.
 */
export function regrow(changes: ChunkChanges, now: number): { changes: ChunkChanges; regrown: number[] } {
    const taken: Record<number, number> = {};
    const regrown: number[] = [];
    for (const [index, regrowsAt] of Object.entries(changes.taken)) {
        if (regrowsAt <= now && !isTransport(changes.fixtures[Number(index)]) && changes.tiles[Number(index)] !== "platform") regrown.push(Number(index));
        else taken[Number(index)] = regrowsAt;
    }
    if (regrown.length === 0) return { changes, regrown };
    const tiles = { ...changes.tiles };
    const fixtures = { ...changes.fixtures };
    for (const index of regrown) {
        delete tiles[index];
        delete fixtures[index];
    }
    return { changes: { tiles, fixtures, taken }, regrown };
}

/** True when nothing in the chunk differs from generation, so it needn't be stored. */
export const isUnchanged = (changes: ChunkChanges) =>
    Object.keys(changes.tiles).length === 0 && Object.keys(changes.fixtures).length === 0 && Object.keys(changes.taken).length === 0;

/** A chunk a play changed: its changes to store, and the chunk as it now reads, to cache. */
export type EditedChunk = { cx: number; cy: number; changes: ChunkChanges; chunk: CaveChunk };

/**
 * A play's edits, chunk by chunk, on top of what each chunk had changed
 * (`changesOf`). Each chunk is generated again to compare against, so a tile
 * put back as it was is forgotten. A deposit taken regrows its hours after `now`.
 */
export function recordEdits(
    cave: CaveDef,
    caveSeed: number,
    edits: TileEdit[],
    changesOf: (cx: number, cy: number) => ChunkChanges | undefined,
    now: number,
): EditedChunk[] {
    const byChunk = new Map<string, { cx: number; cy: number; edits: (TileEdit & { index: number })[] }>();
    for (const edit of edits) {
        const { cx, cy, index } = toChunk(edit.x, edit.y);
        const key = chunkKey(cx, cy);
        const entry = byChunk.get(key) ?? { cx, cy, edits: [] };
        entry.edits.push({ ...edit, index });
        byChunk.set(key, entry);
    }
    return [...byChunk.values()].map(({ cx, cy, edits: chunkEdits }) => {
        const generated = generateChunk(cave, caveSeed, cx, cy);
        let changes = changesOf(cx, cy) ?? noChanges();
        for (const edit of chunkEdits) {
            if (edit.tile) changes = setTile(changes, generated, edit.index, edit.tile);
            if (edit.fixture) changes = setFixture(changes, edit.index, edit.fixture);
            if (edit.regrowHours !== undefined) changes = takeDeposit(changes, edit.index, now + edit.regrowHours * HOUR_MS);
        }
        return { cx, cy, changes, chunk: applyChanges(generated, changes) };
    });
}

/** Somewhere to keep built chunks between reads: a Map, or the World's memory. */
export type ChunkCache = { get(key: string): CaveChunk | undefined; set(key: string, chunk: CaveChunk): void };

/** A player's cave read tile by tile, across chunks. Above the top is bedrock. */
export type CaveReader = {
    tile(x: number, y: number): TileMaterial;
    fixture(x: number, y: number): Fixture | null;
    /** What ore at (x, y) would hold (`depositAt`), whatever the tile is now. */
    deposit(x: number, y: number): string | null;
    chunk(cx: number, cy: number): CaveChunk;
};

/**
 * Reads a player's cave: each chunk is built the first time it's touched,
 * with the player's changes (`changesOf`) on it, and kept in `cache`.
 */
export function caveReader(cave: CaveDef, caveSeed: number, changesOf: (cx: number, cy: number) => ChunkChanges | undefined, cache: ChunkCache = new Map()): CaveReader {
    const chunk = (cx: number, cy: number) => {
        const key = chunkKey(cx, cy);
        let built = cache.get(key);
        if (!built) {
            built = applyChanges(generateChunk(cave, caveSeed, cx, cy), changesOf(cx, cy));
            cache.set(key, built);
        }
        return built;
    };
    return {
        chunk,
        deposit: (x, y) => depositAt(cave, caveSeed, x, y),
        tile: (x, y) => {
            if (y < 0) return "bedrock";
            const at = toChunk(x, y);
            return chunk(at.cx, at.cy).tiles[at.index]!;
        },
        fixture: (x, y) => {
            if (y < 0) return null;
            const at = toChunk(x, y);
            return chunk(at.cx, at.cy).fixtures[at.index] ?? null;
        },
    };
}
