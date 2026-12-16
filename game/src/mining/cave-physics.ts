import { MINING } from "../content";
import type { TileMaterial, TilePhysics } from "../content/mining";
import type { CaveReader, Fixture } from "./cave-chunks";

/**
 * The cave's physics, ticked once after every card play, and the edits a
 * play makes. Pure: a `CaveEdit` holds what changed over the player's cave,
 * and the Worker stores its `edits()` per chunk.
 *
 * Only unsettled tiles move: those next to something that changed (dug, or
 * moved last tick). Everything else stays as generation left it until it's
 * disturbed, so a cave doesn't shift just from being looked at, and a tick
 * stays small. Each tick:
 * - Loose tiles (`falls`: rubble, sand) drop all the way down through open
 *   space, water and gas, which rise past them. One that lands on the
 *   player stops above their head and costs `physics.hit` HP.
 * - Water (`flows`) moves one tile: down into open space or gas, else
 *   sideways where it would fall next. A puddle on a flat floor stays put.
 * - Gas (`sinks` or `rises`) moves one tile the same way through open space.
 * - Water and gas pass straight through a platform's planks (each counts as
 *   one tile of movement); loose tiles land on them.
 * Fluids move a tile a tick, so flooding plays out over turns.
 *
 * PLACEHOLDER: gas is moved, never spread or made; the poison gas cave is
 * its own session (design doc Roadmap, "Later").
 */

export type CavePoint = { x: number; y: number };

/**
 * A tile changed by a play, for the Worker to store: its new material, a
 * rope or ladder placed in it, or its deposit taken (`regrowHours` from now).
 */
export type TileEdit = CavePoint & { tile?: TileMaterial; fixture?: Fixture; regrowHours?: number };

/** A tile the physics moved, for the app to animate. */
export type TileMove = { from: CavePoint; to: CavePoint; tile: TileMaterial };

const pointKey = (x: number, y: number) => `${x},${y}`;

/** A cave with a play's changes written over it. Reads see the changes; `chunk` still reads the cave as it was. */
export class CaveEdit implements CaveReader {
    private readonly tiles = new Map<string, CavePoint & { tile: TileMaterial }>();
    private readonly fixtures = new Map<string, CavePoint & { fixture: Fixture }>();
    private readonly taken = new Map<string, CavePoint & { regrowHours: number }>();

    private readonly base: CaveReader;

    constructor(base: CaveReader) {
        this.base = base;
    }

    tile(x: number, y: number): TileMaterial {
        return this.tiles.get(pointKey(x, y))?.tile ?? this.base.tile(x, y);
    }

    fixture(x: number, y: number): Fixture | null {
        return this.fixtures.get(pointKey(x, y))?.fixture ?? this.base.fixture(x, y);
    }

    chunk(cx: number, cy: number) {
        return this.base.chunk(cx, cy);
    }

    deposit(x: number, y: number) {
        return this.base.deposit(x, y);
    }

    setTile(x: number, y: number, tile: TileMaterial) {
        if (y < 0) throw new Error("Nothing changes above the cave");
        this.tiles.set(pointKey(x, y), { x, y, tile });
    }

    placeFixture(x: number, y: number, fixture: Fixture) {
        if (y < 0) throw new Error("Nothing changes above the cave");
        this.fixtures.set(pointKey(x, y), { x, y, fixture });
    }

    /** A deposit mined out, to refill its tile in `regrowHours`. */
    takeDeposit(x: number, y: number, regrowHours: number) {
        this.taken.set(pointKey(x, y), { x, y, regrowHours });
    }

    /** What differs from the cave as it was, a tile at a time. */
    edits(): TileEdit[] {
        const edits = new Map<string, TileEdit>();
        for (const [key, { x, y, tile }] of this.tiles) if (this.base.tile(x, y) !== tile) edits.set(key, { x, y, tile });
        for (const [key, { x, y, fixture }] of this.fixtures) {
            if (this.base.fixture(x, y) !== fixture) edits.set(key, { ...(edits.get(key) ?? { x, y }), fixture });
        }
        for (const [key, { x, y, regrowHours }] of this.taken) edits.set(key, { ...(edits.get(key) ?? { x, y }), regrowHours });
        return [...edits.values()];
    }
}

/** The tick's outcome: where it left things, and the tiles to look at next tick. */
export type PhysicsTick = { moves: TileMove[]; hit: number; unsettled: CavePoint[] };

const physicsOf = (cave: CaveReader, point: CavePoint): TilePhysics => MINING.tiles[cave.tile(point.x, point.y)].physics;

/** Whether a tile moving this way may go into (x, y). Loose tiles never go into the player's two tiles. */
function canEnter(cave: CaveReader, physics: TilePhysics, x: number, y: number, player: CavePoint): boolean {
    if (y < 0) return false;
    const there = cave.tile(x, y);
    switch (physics) {
        case "falls":
            return (there === "air" || there === "water" || there === "gas") && !(x === player.x && (y === player.y || y === player.y - 1));
        case "flows":
            return there === "air" || there === "gas";
        case "sinks":
        case "rises":
            return there === "air";
        case "still":
            return false;
    }
}

/** The 3×3 around a point: what to look at after it changes. */
const around = (point: CavePoint): CavePoint[] => [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => ({ x: point.x + dx, y: point.y + dy })));

/** Every tile in `points` and around it: what a change there unsettles. */
export const unsettledAround = (points: CavePoint[]): CavePoint[] => points.flatMap(around);

/**
 * One tick of physics over the unsettled tiles near the player. `turn`
 * breaks ties for water with both sides open, so it doesn't always go left.
 */
export function tickPhysics(cave: CaveEdit, unsettled: CavePoint[], player: CavePoint, turn: number): PhysicsTick {
    const { reach, maxUnsettled, hit } = MINING.run.physics;
    const near = (point: CavePoint) => point.y >= 0 && Math.abs(point.x - player.x) <= reach && Math.abs(point.y - player.y) <= reach;
    const unique = new Map<string, CavePoint>();
    for (const point of unsettled) if (near(point)) unique.set(pointKey(point.x, point.y), point);
    const points = [...unique.values()];

    // Downward first, deepest first, so a column comes down together; then rising gas, shallowest first.
    const downward = points.filter((point) => ["falls", "flows", "sinks"].includes(physicsOf(cave, point))).sort((a, b) => b.y - a.y);
    const upward = points.filter((point) => physicsOf(cave, point) === "rises").sort((a, b) => a.y - b.y);

    const arrived = new Set<string>();
    const next = new Map<string, CavePoint>();
    const moves: TileMove[] = [];
    let damage = 0;
    const disturb = (point: CavePoint) => {
        for (const spot of around(point)) next.set(pointKey(spot.x, spot.y), spot);
    };
    const swap = (from: CavePoint, to: CavePoint) => {
        const moving = cave.tile(from.x, from.y);
        cave.setTile(from.x, from.y, cave.tile(to.x, to.y));
        cave.setTile(to.x, to.y, moving);
    };

    for (const point of [...downward, ...upward]) {
        if (arrived.has(pointKey(point.x, point.y))) continue;
        const tile = cave.tile(point.x, point.y);
        const physics = MINING.tiles[tile].physics;
        let to: CavePoint | null = null;

        if (physics === "falls") {
            let y = point.y;
            while (canEnter(cave, physics, point.x, y + 1, player)) {
                swap({ x: point.x, y }, { x: point.x, y: y + 1 });
                y++;
            }
            if (y > point.y) {
                to = { x: point.x, y };
                if (point.x === player.x && y + 2 === player.y) damage += hit;
            }
        } else {
            const dy = physics === "rises" ? -1 : 1;
            // Through planks: the first tile past them, the way it's going.
            const past = (x: number, y: number) => {
                while (y >= 0 && cave.tile(x, y) === "platform") y += dy;
                return y;
            };
            const next = past(point.x, point.y + dy);
            if (canEnter(cave, physics, point.x, next, player)) to = { x: point.x, y: next };
            else {
                const sides = (point.x + point.y + turn) % 2 === 0 ? [-1, 1] : [1, -1];
                const side = sides.find((dx) => canEnter(cave, physics, point.x + dx, point.y, player) && canEnter(cave, physics, point.x + dx, past(point.x + dx, point.y + dy), player));
                if (side !== undefined) to = { x: point.x + side, y: point.y };
            }
            if (to) swap(point, to);
        }

        if (!to) continue;
        arrived.add(pointKey(to.x, to.y));
        moves.push({ from: point, to, tile });
        disturb(point);
        disturb(to);
    }

    return { moves, hit: damage, unsettled: [...next.values()].filter(near).slice(0, maxUnsettled) };
}
