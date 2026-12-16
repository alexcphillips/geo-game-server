import { MINING } from "../content";
import { chunkKey, toChunk, type CaveReader } from "./cave-chunks";
import type { CavePoint } from "./cave-physics";

/**
 * What the player knows of their cave, and what their lamp shows.
 *
 * The lamp (`run.lamp.radius`) lights the open space joined to the player
 * within its radius (light goes round bends, not through rock), and the rock
 * facing that space. Everything it lights becomes known for good: a tile
 * known once stays on the player's map across Runs, shown as it is now.
 * Ore facing lit space is known, and so is what it holds; ore inside the
 * rock within the radius shows only as a glint, which prospecting cards turn
 * into certainty.
 *
 * A torch lights the same way, `run.torch.radius` round it: once when
 * it's set (known for good, like the lamp), and its light can be walked with
 * the lamp out at no HP.
 *
 * Knowledge is a bit per tile, a bitmask per chunk, stored as base64 (the
 * Worker's `cave_knowledge`). Above the cave's top is bedrock, always known.
 */

/** Whether the player knows a tile. */
export type KnownReader = { isKnown(x: number, y: number): boolean };

const pointKey = (x: number, y: number) => `${x},${y}`;

/** Whether `point` is inside the lamp's disc around `from`: the same disc a radius footprint covers. */
export function inLamp(from: CavePoint, point: CavePoint, radius = MINING.run.lamp.radius): boolean {
    const dx = point.x - from.x;
    const dy = point.y - from.y;
    return dx * dx + dy * dy <= radius * radius + radius;
}

/** What a torch at `at` shows: the lamp's light at the torch's radius. Nothing from a torch buried by rubble. */
export function torchLight(cave: CaveReader, at: CavePoint): { lit: CavePoint[]; glints: CavePoint[] } {
    if (MINING.tiles[cave.tile(at.x, at.y)].solid) return { lit: [], glints: [] };
    return lampLight(cave, at, MINING.run.torch.radius);
}

/** Which tiles the torches near them light, for walking with the lamp out. Each torch's light is worked out once, so make one per step. */
export class TorchLight {
    private readonly torches = new Map<string, Set<string>>();
    private readonly cave: CaveReader;

    constructor(cave: CaveReader) {
        this.cave = cave;
    }

    isLit(x: number, y: number): boolean {
        const radius = MINING.run.torch.radius;
        for (let ty = y - radius; ty <= y + radius; ty++) {
            for (let tx = x - radius; tx <= x + radius; tx++) {
                if (this.cave.fixture(tx, ty) !== "torch" || !inLamp({ x: tx, y: ty }, { x, y }, radius)) continue;
                const key = pointKey(tx, ty);
                let lit = this.torches.get(key);
                if (!lit) {
                    lit = new Set(torchLight(this.cave, { x: tx, y: ty }).lit.map((point) => pointKey(point.x, point.y)));
                    this.torches.set(key, lit);
                }
                if (lit.has(pointKey(x, y))) return true;
            }
        }
        return false;
    }
}

/** What the lamp shows from `from`: the tiles it lights (open space and the rock facing it), and the glints of ore buried in the rock. */
export function lampLight(cave: CaveReader, from: CavePoint, radius = MINING.run.lamp.radius): { lit: CavePoint[]; glints: CavePoint[] } {
    const solid = (x: number, y: number) => MINING.tiles[cave.tile(x, y)].solid;
    const lit = new Map<string, CavePoint>();
    const open: CavePoint[] = [{ x: from.x, y: from.y }];
    const reached = new Set([pointKey(from.x, from.y)]);
    // Light floods through open space, across or down, inside the disc.
    while (open.length > 0) {
        const point = open.pop()!;
        lit.set(pointKey(point.x, point.y), point);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const next = { x: point.x + dx, y: point.y + dy };
            const key = pointKey(next.x, next.y);
            if (reached.has(key) || !inLamp(from, next, radius) || solid(next.x, next.y)) continue;
            reached.add(key);
            open.push(next);
        }
    }
    // The rock facing lit space, corners too.
    for (const point of [...lit.values()]) {
        for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
                const x = point.x + dx;
                const y = point.y + dy;
                if (solid(x, y)) lit.set(pointKey(x, y), { x, y });
            }
        }
    }
    const glints: CavePoint[] = [];
    for (let y = from.y - radius; y <= from.y + radius; y++) {
        for (let x = from.x - radius; x <= from.x + radius; x++) {
            if (!lit.has(pointKey(x, y)) && inLamp(from, { x, y }, radius) && cave.tile(x, y) === "ore") glints.push({ x, y });
        }
    }
    return { lit: [...lit.values()].filter((point) => point.y >= 0), glints };
}

const maskBytes = () => (MINING.generation.chunkSize * MINING.generation.chunkSize) / 8;

export function encodeSeen(mask: Uint8Array): string {
    let binary = "";
    for (const byte of mask) binary += String.fromCharCode(byte);
    return btoa(binary);
}

export function decodeSeen(seen: string): Uint8Array {
    const mask = new Uint8Array(maskBytes());
    const binary = atob(seen);
    for (let i = 0; i < Math.min(binary.length, mask.length); i++) mask[i] = binary.charCodeAt(i);
    return mask;
}

/** One chunk's knowledge to store. */
export type ChunkKnowledge = { cx: number; cy: number; seen: string };

/** A player's knowledge of one cave: read chunk by chunk through `load` (stored base64, if any), learned into, and the chunks it changed handed back to store. */
export class CaveKnowledge implements KnownReader {
    private readonly masks = new Map<string, Uint8Array>();
    private readonly changed = new Map<string, { cx: number; cy: number }>();
    private readonly load: (cx: number, cy: number) => string | undefined;

    constructor(load: (cx: number, cy: number) => string | undefined) {
        this.load = load;
    }

    private mask(cx: number, cy: number): Uint8Array {
        const key = chunkKey(cx, cy);
        let mask = this.masks.get(key);
        if (!mask) {
            const stored = this.load(cx, cy);
            mask = stored ? decodeSeen(stored) : new Uint8Array(maskBytes());
            this.masks.set(key, mask);
        }
        return mask;
    }

    isKnown(x: number, y: number): boolean {
        if (y < 0) return true;
        const { cx, cy, index } = toChunk(x, y);
        return (this.mask(cx, cy)[index >> 3]! & (1 << (index & 7))) !== 0;
    }

    /** Marks tiles known; how many weren't already. */
    learn(points: Iterable<CavePoint>): number {
        let learned = 0;
        for (const { x, y } of points) {
            if (y < 0) continue;
            const { cx, cy, index } = toChunk(x, y);
            const mask = this.mask(cx, cy);
            const bit = 1 << (index & 7);
            if (mask[index >> 3]! & bit) continue;
            mask[index >> 3] = mask[index >> 3]! | bit;
            this.changed.set(chunkKey(cx, cy), { cx, cy });
            learned++;
        }
        return learned;
    }

    /** Every chunk learned into since this was made, to store. */
    changedChunks(): ChunkKnowledge[] {
        return [...this.changed.values()].map(({ cx, cy }) => ({ cx, cy, seen: encodeSeen(this.mask(cx, cy)) }));
    }
}
