import type { CaveChunk, ChunkCache } from "../../../../game/src/mining/cave-chunks";

/**
 * Built cave chunks, kept in the World's memory so a Run doesn't rebuild
 * them every move (~1.5 ms each, and a path can cross several). Keyed by
 * Run: a new Run starts from what's stored, so it sees regrowth and nothing
 * stale. The least recently used go first past `limit` (each is ~8 KB);
 * a restart forgets them all, which only costs rebuilding.
 */
export class ChunkMemory {
    private readonly chunks = new Map<string, CaveChunk>();
    private readonly limit: number;

    constructor(limit = 2_000) {
        this.limit = limit;
    }

    /** One Run's chunks. A chunk set again (dug or moved by a play) replaces the kept one. */
    forRun(runId: string): ChunkCache {
        return {
            get: (key) => {
                const id = `${runId}:${key}`;
                const chunk = this.chunks.get(id);
                if (chunk) {
                    // Most recently used goes last: a Map keeps insertion order.
                    this.chunks.delete(id);
                    this.chunks.set(id, chunk);
                }
                return chunk;
            },
            set: (key, chunk) => {
                const id = `${runId}:${key}`;
                this.chunks.delete(id);
                this.chunks.set(id, chunk);
                while (this.chunks.size > this.limit) this.chunks.delete(this.chunks.keys().next().value!);
            },
        };
    }

    get size() {
        return this.chunks.size;
    }
}
