import { rollPools } from "../combat/combatants";
import { CONTENT, MINING } from "../content";
import type { BuildKind, CardSupplyKind, MiningFootprint, MiningReveal, SupplyStats, TileMaterial, TransportKind } from "../content/mining";
import { createRng, type Rng } from "../engine/rng";
import { withFortune } from "../farming/farm";
import { bandAt, isHold, isTransport, type CaveReader } from "./cave-chunks";
import { inLamp, lampLight, torchLight, TorchLight, type KnownReader } from "./cave-knowledge";
import { CaveEdit, tickPhysics, unsettledAround, type CavePoint, type TileEdit, type TileMove } from "./cave-physics";

/**
 * The cave Run: where the player is, their lamp's light and their HP, and
 * how they move. Pure, like the other Runs: each step takes the stored state
 * and the cave (a `CaveReader` over the player's chunks) and returns the next
 * state; the Worker saves it.
 *
 * The player is two tiles tall and one wide: feet at (x, y), head at
 * (x, y - 1), both in open space (above the cave counts as open: the way
 * in), so a one-tile-high gap is too low to get through. They stay put
 * while something holds them: rock or planks underfoot, a rope or ladder,
 * or water. Walls give no grip (the user's call): there's no climbing bare
 * rock, not even a one-wide shaft. The way up is a one-tile ledge, a rope,
 * ladder, lift or platform stairs, a rubble ramp, or swimming. A move is a tap on a tile: the cheapest path there is found and
 * walked, at `light.move` a tile whichever way: across, down, up a ledge,
 * a rope or ladder, or swimming.
 * Stepping off an edge drops the player straight down, free, until rock, a
 * platform, a rope or ladder, or water stops them; past `fall.safeTiles` it costs HP, unless they land in water. Paths
 * avoid falls that hurt where they can.
 *
 * A platform is a floor for the tile above it, and open space itself: the
 * player stands on it, can step down into it to drop through, and can't go
 * up out of a platform tile (feet or head in it, under the planks) except on
 * a rope or ladder hung through it. Stairs of platforms are climbed a step
 * at a time.
 *
 * The player only knows what their lamp has lit or a card has revealed
 * (`cave-knowledge.ts`): a move must be to a known tile, standing only on
 * known tiles on the way (a drop may fall through the dark). Each step
 * hands back what it lit and revealed, for the Worker to remember.
 *
 * A card play is one turn: it burns the card's light and a charge, acts on
 * its footprint (digging what its capability breaks, refuelling the lamp,
 * revealing tiles through rock), then the cave's physics ticks
 * (`cave-physics.ts`) and so does exposure, which the card may then ease.
 * Aimed at a tile out of its reach, a card walks the player over first
 * (`walkUp`): to the nearest place it can be played there, over explored
 * tiles close by, with no fall that hurts; with no such place, it's refused and nothing is spent.
 * A card may dig only ore (the rock around it left standing), add Mining
 * Fortune to what it mines, or bring the rock down as rubble that falls
 * rather than open it up. A player left with nothing
 * holding them drops, as from a step. Moves are free of turns: nothing
 * ticks while walking. The pickaxe's tier is fixed when the Run starts.
 *
 * Ropes, ladders and transport are the plan for the trip back. A Build (no
 * card; a turn, at `light.build`) lays a packed rope, ladder, rail or lift;
 * each stays in the cave, and the tiles under a rail or lift never regrow.
 * A Build also sets a torch: it holds nobody up, but it lights
 * `torch.radius` round it (`cave-knowledge.ts`), and with the lamp out its
 * light is walked at no HP: a trail home.
 * A move rides transport: from one end of a rail or lift line to another,
 * in an instant and for nothing, even with the lamp out.
 *
 * Digging an ore tile takes its deposit into the haul: what the tile holds
 * is fixed by the cave's seed, how much is rolled, with Mining Fortune. The
 * tile regrows later (`cave-chunks.ts` `regrow`). Each ore tile mined may
 * also turn up a special find from its band, carried unopened. The haul
 * and finds weigh against the pack's capacity: with no room for an ore's
 * deposit, digging leaves that ore in the rock. Dropping haul is free.
 * Every ore tile mined gives its deposit's Mining XP, kept however the Run
 * ends.
 *
 * The first time a Run gets down to one of the cave's `depthChests`, the
 * player takes the chest: it weighs nothing and opens on walking out. Dying
 * loses it, but it's there again next Run.
 *
 * The only way out is on foot, from the entrance tile: the trip back is the
 * point. Walking out keeps the haul and opens every find. Out of light, the
 * player can still feel their way over tiles they know, at `dark.hpPerTile`
 * HP a tile (none in torchlight) (card plays need the light); worn to the max by exposure, every
 * card play costs `exposure.hpAtMax` HP. At 0 HP they die, and so does a
 * Run left too long (`abandonCave`) or given up (`giveUp`, anywhere): haul
 * and finds are lost (and the Worker takes the purse), the XP kept.
 *
 * PLACEHOLDER: light, fall, exposure, dark and pack numbers until the starter-card smoke run.
 */

export class MiningRuleError extends Error {}

export type { CavePoint };

/** The entrance's `@`: where every Run starts, and the only way out on foot. */
export const CAVE_EXIT: CavePoint = { x: 0, y: 0 };

/** walked: left on the entrance tile. died: at 0 HP (`knocked-out`), or the Run left too long (`abandoned`). */
export type CaveRunEnd = { kind: "walked"; reason: "left" } | { kind: "died"; reason: "knocked-out" | "abandoned" | "gave-up" };

export type ItemCount = { itemId: string; quantity: number };

/** A find opened on walking out, and what it gave. */
export type OpenedFind = { itemId: string; items: ItemCount[] };

/**
 * How the Run ended. Walked out: the haul and what each find opened into,
 * to take home. Died: nothing, and `lost` is what was carried (haul and
 * finds). The XP is kept either way.
 */
export type CaveRunResult = CaveRunEnd & {
    haul: ItemCount[];
    opened: OpenedFind[];
    lost: ItemCount[];
    /** Walked out: each depth chest opened, and what it gave. */
    chests: OpenedChest[];
    /** Died: the depths of the chests left behind; they're there again next Run. */
    lostChests: number[];
    xp: number;
};

/** A depth chest opened on walking out, and what it gave. */
export type OpenedChest = { depth: number; items: ItemCount[] };

/** A find carried unopened, and the band (by index) it came from, whose table it opens on. */
export type CarriedFind = { itemId: string; band: number };

/** A mining card in the Run's hand. */
export type MiningHandCard = { inventoryId: string; itemId: string; cardId: string; chargesLeft: number };

/**
 * What the player brings in: the held pickaxe's tier (null without one),
 * the hand, the supplies packed at camp by item id, Mining Fortune, the
 * pack's capacity (`run.pack.capacity` plus Pack Capacity), the lamp's
 * light (`run.startLight` plus Lamp Light), and the depths of the chests
 * they've already carried out of this cave.
 */
export type CaveRunSetup = { pickTier: number | null; hand: MiningHandCard[]; supplies: Record<string, number>; fortune: number; capacity?: number; light?: number; chestsTaken?: number[] };

const EMPTY_SETUP: CaveRunSetup = { pickTier: null, hand: [], supplies: {}, fortune: 0 };

export type CaveRunState = {
    caveId: string;
    /** The Run's dice: its seed and how many numbers it has drawn. */
    seed: number;
    draws: number;
    x: number;
    y: number;
    light: number;
    maxLight: number;
    /** HP, carried in from outside and back out. */
    hp: number;
    maxHp: number;
    /** Tiles moved this Run. */
    moved: number;
    /** The deepest tile reached this Run. */
    deepest: number;
    /** Built up by hostile bands and gas, up to `exposure.max`, where every play hurts. */
    exposure: number;
    pickTier: number | null;
    hand: MiningHandCard[];
    /** Supplies left, by item id. */
    supplies: Record<string, number>;
    /** Mining Fortune, fixed when the Run starts. */
    fortune: number;
    /** The most the pack holds, by weight. */
    capacity: number;
    /** Deposits mined, by item id. */
    haul: Record<string, number>;
    /** Special finds carried unopened, in the order found. */
    finds: CarriedFind[];
    /** Depths of the chests found this Run, carried unopened. */
    chests: number[];
    /** Depths of the chests carried out on earlier Runs. */
    chestsTaken: number[];
    /** Mining XP earned this Run. */
    xp: number;
    /** Cards played this Run. */
    plays: number;
    /** Tiles the physics looks at next tick. */
    unsettled: CavePoint[];
    result: CaveRunResult | null;
};

/**
 * A card play aims at a tile, walking up to it first if it's out of reach; `supplyId`
 * picks which supply when more than one kind would do. A drop throws away
 * haul or finds to make room in the pack.
 */
export type MiningAction =
    | { type: "move"; x: number; y: number }
    | { type: "play"; inventoryId: string; target?: CavePoint; supplyId?: string }
    | { type: "drop"; itemId: string; quantity: number }
    | { type: "build"; supplyId: string; target: CavePoint }
    | { type: "leave" }
    | { type: "give-up" };

/** A drop on the way: from the tile it started at to where it landed. */
export type CaveFall = { from: CavePoint; to: CavePoint; damage: number };

/** What a card play (or a Build) did, for the app and the Worker. */
export type CardPlay = {
    /** Null for a Build. */
    cardId: string | null;
    /** Tiles it broke, and what they were. */
    dug: (CavePoint & { tile: TileMaterial })[];
    /** Ore it mined: what each deposit gave. */
    mined: (CavePoint & ItemCount)[];
    /** Special finds it turned up. */
    found: string[];
    /** Ore it left in the rock for want of room in the pack. */
    leftForRoom: CavePoint[];
    /** Ropes or ladders it hung, or rails or a lift it built. */
    placed: (CavePoint & { fixture: BuildKind })[];
    /** The supply it used up, if any. */
    used: string | null;
    /** What the tiles it dug became: open space, or rubble brought down. */
    leaves: TileMaterial;
    /** What the physics tick moved, and the HP falling rubble cost. */
    moves: TileMove[];
    hit: number;
    /** Exposure this play added (negative: eased off). */
    exposure: number;
    /** HP exposure cost, at its max. */
    exposureHit: number;
    /** Tiles it revealed through rock. */
    revealed: CavePoint[];
};

/**
 * A step's outcome: the new state; for the app, the tiles walked through (before the card, in a play)
 * (the start excluded), the falls on the way and the card play; for the
 * Worker, the tiles to store and the tiles the player now knows (`seen`:
 * lit on the way or revealed, some perhaps known already).
 */
export type MiningStep = { state: CaveRunState; path: CavePoint[]; falls: CaveFall[]; rides: CaveRide[]; play: CardPlay | null; edits: TileEdit[]; seen: CavePoint[] };

/** A ride on the way: from one end of a rail or lift line to another, in an instant. */
export type CaveRide = { kind: TransportKind; from: CavePoint; to: CavePoint };

/** A fall longer than this finds no floor: refused rather than searched. */
const MAX_FALL = 256;

/** How much a point of fall damage weighs against a point of light when picking a path. */
const DAMAGE_WEIGHT = 10;

export function newCaveRun(caveId: string, health: { current: number; max: number }, setup: CaveRunSetup = EMPTY_SETUP, seed = 1): CaveRunState {
    if (!CONTENT.caves[caveId]) throw new MiningRuleError(`No cave "${caveId}"`);
    const light = setup.light ?? MINING.run.startLight;
    return {
        caveId,
        seed,
        draws: 0,
        ...CAVE_EXIT,
        light,
        maxLight: light,
        hp: health.current,
        maxHp: health.max,
        moved: 0,
        deepest: CAVE_EXIT.y,
        exposure: 0,
        pickTier: setup.pickTier,
        hand: setup.hand,
        supplies: setup.supplies,
        fortune: setup.fortune,
        capacity: setup.capacity ?? MINING.run.pack.capacity,
        haul: {},
        finds: [],
        chests: [],
        chestsTaken: setup.chestsTaken ?? [],
        xp: 0,
        plays: 0,
        unsettled: [],
        result: null,
    };
}

const isSolid = (tile: TileMaterial) => MINING.tiles[tile].solid;

/** Something to stand on at (x, y): rock, or a platform's planks. */
const isFloor = (cave: CaveReader, x: number, y: number) => {
    const tile = cave.tile(x, y);
    return isSolid(tile) || tile === "platform";
};

/** Under planks at (x, y), with no rope or ladder through them to climb: no going up from there. */
const underPlanks = (cave: CaveReader, x: number, y: number) => cave.tile(x, y) === "platform" && !isHold(cave.fixture(x, y));

/** Whether the player fits with their feet at (x, y): that tile and the one above open (above the cave counts as open). */
export function fits(cave: CaveReader, x: number, y: number): boolean {
    return !isSolid(cave.tile(x, y)) && (y <= 0 || !isSolid(cave.tile(x, y - 1)));
}

/** Whether (x, y) is one of the player's two tiles. */
export const onBody = (player: CavePoint, x: number, y: number) => x === player.x && (y === player.y || y === player.y - 1);

/** The player fits, and something keeps them there: rock or a platform under them, a rope or ladder, or water. Walls give no grip. */
export function isHeld(cave: CaveReader, x: number, y: number): boolean {
    if (!fits(cave, x, y)) return false;
    return cave.tile(x, y) === "water" || isHold(cave.fixture(x, y)) || isHold(cave.fixture(x, y - 1)) || isFloor(cave, x, y + 1);
}

/** Where a drop through (x, y) stops: the first tile with rock or a platform under it, a rope or ladder, or water. Null past `MAX_FALL`. */
function landing(cave: CaveReader, x: number, y: number): number | null {
    for (let row = y; row < y + MAX_FALL; row++) {
        if (cave.tile(x, row) === "water" || isHold(cave.fixture(x, row)) || isFloor(cave, x, row + 1)) return row;
    }
    return null;
}

/** What a fall from row `fromY` to `landed` costs: nothing into water or within `safeTiles`. */
function fallDamage(cave: CaveReader, x: number, fromY: number, landed: number): number {
    const { safeTiles, damagePerTile } = MINING.run.fall;
    return cave.tile(x, landed) === "water" ? 0 : Math.max(0, landed - fromY - safeTiles) * damagePerTile;
}

/** A step of a route: a move to a neighbouring tile (perhaps dropping on the way), or a ride between two ends of a line. */
type Edge = { to: CavePoint; light: number; damage: number; fall: CaveFall | null; ride?: CaveRide };

/** Where the next tile of a line can be: a rail across, or a step up or down; a lift straight up or down. */
const LINE_STEPS: Record<TransportKind, [number, number][]> = {
    rail: [[-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]],
    lift: [[0, -1], [0, 1]],
};

/**
 * The ends of the line through (x, y): its open tiles joined by the same
 * transport (up to `ride.maxTiles`) with one neighbour on it or none. A
 * straight line has two; rails laid to meet can have more. Null off a line.
 */
function lineEnds(cave: CaveReader, x: number, y: number): { kind: TransportKind; ends: CavePoint[] } | null {
    const kind = cave.fixture(x, y);
    if (!isTransport(kind) || isSolid(cave.tile(x, y))) return null;
    const onLine = (point: CavePoint) => point.y >= 0 && cave.fixture(point.x, point.y) === kind && !isSolid(cave.tile(point.x, point.y));
    const neighbours = (point: CavePoint) => LINE_STEPS[kind].map(([dx, dy]) => ({ x: point.x + dx, y: point.y + dy })).filter(onLine);
    const tiles: CavePoint[] = [{ x, y }];
    const reached = new Set([pointKey({ x, y })]);
    for (let i = 0; i < tiles.length && tiles.length < MINING.run.ride.maxTiles; i++) {
        for (const next of neighbours(tiles[i]!)) {
            if (reached.has(pointKey(next))) continue;
            reached.add(pointKey(next));
            tiles.push(next);
        }
    }
    return { kind, ends: tiles.filter((tile) => neighbours(tile).length <= 1) };
}

/** Every move from a tile the player is held at: across, down, up, and up a one-tile ledge. */
function edgesFrom(cave: CaveReader, from: CavePoint): Edge[] {
    const { light } = MINING.run;
    const edges: Edge[] = [];

    // Across or down: held there, or a drop to wherever it lands.
    const stepTo = (x: number, y: number, cost: number) => {
        if (!fits(cave, x, y)) return;
        if (isHeld(cave, x, y)) {
            edges.push({ to: { x, y }, light: cost, damage: 0, fall: null });
            return;
        }
        const landed = landing(cave, x, y);
        if (landed === null) return;
        const damage = fallDamage(cave, x, from.y, landed);
        const to = { x, y: landed };
        edges.push({ to, light: cost, damage, fall: { from: { x, y }, to, damage } });
    };
    stepTo(from.x - 1, from.y, light.move);
    stepTo(from.x + 1, from.y, light.move);
    const below = { x: from.x, y: from.y + 1 };
    stepTo(below.x, below.y, light.move);

    // Up, only to somewhere that holds: no jumping. A ledge needs head room on top. Never up through planks without a rope or ladder.
    if (underPlanks(cave, from.x, from.y) || underPlanks(cave, from.x, from.y - 1)) return edges;
    const up = { x: from.x, y: from.y - 1 };
    if (isHeld(cave, up.x, up.y)) edges.push({ to: up, light: light.move, damage: 0, fall: null });
    for (const dx of [-1, 1]) {
        const ledge = { x: from.x + dx, y: from.y - 1 };
        if (isHeld(cave, ledge.x, ledge.y)) edges.push({ to: ledge, light: light.move, damage: 0, fall: null });
    }
    return edges;
}

type Route = { light: number; damage: number; edges: Edge[] };

const pointKey = (point: CavePoint) => `${point.x},${point.y}`;

/** What limits a search for a way: `darkHp`, with the lamp out, is the HP a tile costs to reach (none in torchlight); `allows`, which steps may be taken; `stopAt`, the tile to stop looking at. */
type RouteLimits = { darkHp?: (point: CavePoint) => number; allows?: (edge: Edge) => boolean; stopAt?: CavePoint };

/**
 * The cheapest ways from `from` (light, with damage and `darkHp` weighed in)
 * standing only on known tiles, looking at no more than `pathSearchTiles`
 * tiles. From an end of a rail or lift line, every other end of it is one
 * free ride away. Hands back the way to a tile, or null with none.
 */
function findRoutes(cave: CaveReader, known: KnownReader, from: CavePoint, { darkHp, allows, stopAt }: RouteLimits = {}): (to: CavePoint) => Route | null {
    const target = stopAt && pointKey(stopAt);
    const rideEdges = (point: CavePoint): Edge[] => {
        const line = lineEnds(cave, point.x, point.y);
        if (!line?.ends.some((end) => pointKey(end) === pointKey(point))) return [];
        const from = { x: point.x, y: point.y };
        return line.ends.filter((end) => pointKey(end) !== pointKey(point) && fits(cave, end.x, end.y)).map((end) => ({ to: end, light: 0, damage: 0, fall: null, ride: { kind: line.kind, from, to: end } }));
    };
    const best = new Map<string, { cost: number; light: number; damage: number; via: Edge | null; prev: string | null }>();
    best.set(pointKey(from), { cost: 0, light: 0, damage: 0, via: null, prev: null });
    const done = new Set<string>();
    const queue = new MinQueue<CavePoint>();
    queue.push(from, 0);
    while (queue.size > 0 && done.size < MINING.run.pathSearchTiles) {
        const point = queue.pop()!;
        const key = pointKey(point);
        if (done.has(key)) continue;
        done.add(key);
        if (key === target) break;
        const here = best.get(key)!;
        for (const edge of [...edgesFrom(cave, point), ...rideEdges(point)]) {
            const next = pointKey(edge.to);
            if (done.has(next) || !known.isKnown(edge.to.x, edge.to.y) || allows?.(edge) === false) continue;
            const cost = here.cost + edge.light + (edge.damage + (darkHp?.(edge.to) ?? 0)) * DAMAGE_WEIGHT;
            const seen = best.get(next);
            if (seen && seen.cost <= cost) continue;
            best.set(next, { cost, light: here.light + edge.light, damage: here.damage + edge.damage, via: edge, prev: key });
            queue.push(edge.to, cost);
        }
    }
    return (to) => {
        if (!done.has(pointKey(to))) return null;
        const edges: Edge[] = [];
        const end = best.get(pointKey(to))!;
        for (let entry = end; entry.via && entry.prev; entry = best.get(entry.prev)!) edges.unshift(entry.via);
        return { light: end.light, damage: end.damage, edges };
    };
}

/** How much one of an item weighs in the pack. */
export function itemWeight(itemId: string): number {
    const item = CONTENT.items[itemId];
    return item?.kind === "material" ? (item.weight ?? 1) : 1;
}

/** What the haul and the finds weigh together. */
export function packWeight(state: Pick<CaveRunState, "haul" | "finds">): number {
    let weight = 0;
    for (const [itemId, quantity] of Object.entries(state.haul)) weight += quantity * itemWeight(itemId);
    for (const find of state.finds) weight += itemWeight(find.itemId);
    return weight;
}

/** Ends the Run: walked out, the haul and every find opened; died, all of it lost. */
function endRun(state: CaveRunState, end: CaveRunEnd): CaveRunState {
    const haul = Object.entries(state.haul).map(([itemId, quantity]) => ({ itemId, quantity }));
    if (end.kind === "died") {
        const lost = [...haul];
        for (const find of state.finds) {
            const same = lost.find((entry) => entry.itemId === find.itemId);
            if (same) same.quantity += 1;
            else lost.push({ itemId: find.itemId, quantity: 1 });
        }
        return { ...state, result: { ...end, haul: [], opened: [], lost, chests: [], lostChests: state.chests, xp: state.xp } };
    }
    const rng = createRng(state.seed, state.draws);
    const cave = CONTENT.caves[state.caveId]!;
    const opened = state.finds.map((find): OpenedFind => {
        const entry = cave.bands[find.band]?.finds.find((candidate) => candidate.itemId === find.itemId);
        return { itemId: find.itemId, items: entry ? rollPools(entry.opens, rng) : [] };
    });
    const chests = state.chests.map((depth): OpenedChest => {
        const chest = cave.depthChests.find((candidate) => candidate.depth === depth);
        return { depth, items: chest ? rollPools(chest.pools, rng) : [] };
    });
    return { ...state, draws: rng.draws(), result: { ...end, haul, opened, lost: [], chests, lostChests: [], xp: state.xp } };
}

/** Walking out: only from the entrance tile. */
export function leaveCave(state: CaveRunState): CaveRunState {
    if (state.result) throw new MiningRuleError("You've left the cave");
    if (state.x !== CAVE_EXIT.x || state.y !== CAVE_EXIT.y) throw new MiningRuleError("The only way out is the entrance. Make your way back up to it.");
    return endRun(state, { kind: "walked", reason: "left" });
}

/** Giving up, anywhere: the same as dying (the user's call), for a player who can't, or won't, make it back. */
export function giveUp(state: CaveRunState): CaveRunState {
    if (state.result) throw new MiningRuleError("You've left the cave");
    return endRun(state, { kind: "died", reason: "gave-up" });
}

/** A Run left too long: the player didn't make it out. Needs no cave. */
export function abandonCave(state: CaveRunState): CaveRunState {
    if (state.result) return state;
    return endRun(withChests(state), { kind: "died", reason: "abandoned" });
}

/** At 0 HP: died where they stand. */
const knockedOut = (state: CaveRunState) => endRun({ ...state, hp: 0 }, { kind: "died", reason: "knocked-out" });

/** Throws away haul, then finds (the latest first), to make room. Free: no turn passes. */
function dropItems(state: CaveRunState, itemId: string, quantity: number): CaveRunState {
    if (!Number.isInteger(quantity) || quantity < 1) throw new MiningRuleError("Drop at least one");
    const inHaul = state.haul[itemId] ?? 0;
    const inFinds = state.finds.filter((find) => find.itemId === itemId).length;
    if (inHaul + inFinds < quantity) throw new MiningRuleError("You aren't carrying that many");
    const haul = { ...state.haul };
    const fromHaul = Math.min(inHaul, quantity);
    if (inHaul - fromHaul > 0) haul[itemId] = inHaul - fromHaul;
    else delete haul[itemId];
    let fromFinds = quantity - fromHaul;
    const finds = [...state.finds];
    for (let i = finds.length - 1; i >= 0 && fromFinds > 0; i--) {
        if (finds[i]!.itemId !== itemId) continue;
        finds.splice(i, 1);
        fromFinds--;
    }
    return { ...state, haul, finds };
}

/** Collects the tiles a step lit or revealed, once each. */
class Seen {
    private readonly points = new Map<string, CavePoint>();

    add(points: CavePoint[]) {
        for (const { x, y } of points) this.points.set(pointKey({ x, y }), { x, y });
    }

    light(cave: CaveReader, at: CavePoint) {
        this.add(lampLight(cave, at).lit);
    }

    list(): CavePoint[] {
        return [...this.points.values()];
    }
}

/** One step of a cave Run: a move to a tile, a card play, or leaving. `known` is what the player knew before it. */
export function stepMining(cave: CaveReader, state: CaveRunState, action: MiningAction, known: KnownReader): MiningStep {
    const step = takeStep(cave, withChests(state), action, known);
    return { ...step, state: findChests(step.state) };
}

/** A Run stored before depth chests: one with none. */
const withChests = (state: CaveRunState): CaveRunState => ({ ...state, chests: state.chests ?? [], chestsTaken: state.chestsTaken ?? [] });

/** Takes every depth chest the Run has got down to, but for those carried out on earlier Runs. */
function findChests(state: CaveRunState): CaveRunState {
    if (state.result) return state;
    const found = CONTENT.caves[state.caveId]!.depthChests.map((chest) => chest.depth).filter(
        (depth) => depth <= state.deepest && !state.chests.includes(depth) && !state.chestsTaken.includes(depth),
    );
    return found.length > 0 ? { ...state, chests: [...state.chests, ...found] } : state;
}

function takeStep(cave: CaveReader, state: CaveRunState, action: MiningAction, known: KnownReader): MiningStep {
    if (action.type === "leave") return { state: leaveCave(state), path: [], falls: [], rides: [], play: null, edits: [], seen: [] };
    if (action.type === "give-up") return { state: giveUp(state), path: [], falls: [], rides: [], play: null, edits: [], seen: [] };
    if (state.result) throw new MiningRuleError("You've left the cave");
    if (action.type === "play") return playCard(cave, known, state, action);
    if (action.type === "build") return build(cave, known, state, action);
    if (action.type === "drop") return { state: dropItems(state, action.itemId, action.quantity), path: [], falls: [], rides: [], play: null, edits: [], seen: [] };

    const to = { x: action.x, y: action.y };
    if (to.x === state.x && to.y === state.y) throw new MiningRuleError("You're already there");
    if (!known.isKnown(to.x, to.y)) throw new MiningRuleError("You haven't seen that far");
    if (!isHeld(cave, to.x, to.y)) throw new MiningRuleError("You can't stand there");
    // With the lamp out, a tile costs HP to feel your way to, except in torchlight (either of the player's tiles in it).
    const torches = new TorchLight(cave);
    const inTorchlight = (point: CavePoint) => torches.isLit(point.x, point.y) || torches.isLit(point.x, point.y - 1);
    const darkHp = (point: CavePoint) => (inTorchlight(point) ? 0 : MINING.run.dark.hpPerTile);
    const route = findRoutes(cave, known, state, { stopAt: to, darkHp: state.light > 0 ? undefined : darkHp })(to);
    if (!route) throw new MiningRuleError("You can't get there from here");

    return { ...walk(cave, state, route, darkHp), play: null, edits: [] };
}

/** What walking a route did. */
type Walk = Pick<MiningStep, "state" | "path" | "falls" | "rides" | "seen">;

/**
 * A route walked edge by edge, so a fall that knocks the player out stops
 * them where they land; the lamp lights each tile on the way. Past the end
 * of the light they feel their way, at `darkHp` HP a tile (none in
 * torchlight), and light nothing new.
 */
function walk(cave: CaveReader, state: CaveRunState, route: Route, darkHp: (point: CavePoint) => number): Walk {
    let next: CaveRunState = state;
    const path: CavePoint[] = [];
    const falls: CaveFall[] = [];
    const rides: CaveRide[] = [];
    const seen = new Seen();
    for (const edge of route.edges) {
        if (edge.ride) {
            // Free and instant, lamp or no lamp: the player is at the other end.
            rides.push(edge.ride);
            path.push(edge.to);
            if (next.light > 0) seen.light(cave, edge.to);
            else seen.add([edge.to]);
            next = { ...next, ...edge.to, deepest: Math.max(next.deepest, edge.to.y) };
            continue;
        }
        if (edge.fall) path.push(edge.fall.from);
        path.push(edge.to);
        const lit = next.light >= edge.light && next.light > 0;
        if (lit) {
            if (edge.fall) seen.light(cave, edge.fall.from);
            seen.light(cave, edge.to);
        } else {
            seen.add(edge.fall ? [edge.fall.from, edge.to] : [edge.to]);
        }
        next = {
            ...next,
            ...edge.to,
            light: lit ? next.light - edge.light : 0,
            hp: next.hp - edge.damage - (lit ? 0 : darkHp(edge.to)),
            moved: next.moved + 1 + (edge.fall ? edge.fall.to.y - edge.fall.from.y : 0),
            deepest: Math.max(next.deepest, edge.to.y),
        };
        if (edge.fall) falls.push(edge.fall);
        if (next.hp <= 0) return { state: knockedOut(next), path, falls, rides, seen: seen.list() };
    }
    return { state: next, path, falls, rides, seen: seen.list() };
}

/** Chebyshev distance: a diagonal step counts as one. */
const reach = (from: CavePoint, to: CavePoint) => Math.max(Math.abs(to.x - from.x), Math.abs(to.y - from.y));

/** Chebyshev distance from the nearer of the player's two tiles: 0 on them. */
const bodyReach = (player: CavePoint, to: CavePoint) => Math.min(reach(player, to), reach({ x: player.x, y: player.y - 1 }, to));

/**
 * The tiles a footprint covers from the player, aimed at `target`, as lanes:
 * a tunnel's rows (or columns) outward from the player, which stop at the
 * first rock that holds; every other shape's tiles each on their own. Range
 * is from the nearer of the player's two tiles. A tunnel across is as tall
 * as the player (aimed level with their feet or head), plus a row up for
 * each extra width; up runs from the head, down from the feet. Never the
 * player's own tiles, nor above the cave.
 */
export function footprintLanes(footprint: MiningFootprint, from: CavePoint, aim: CavePoint | undefined): CavePoint[][] {
    if (footprint.shape === "self") return [];
    // A footprint with no range is around the player.
    const target = aim ?? ("range" in footprint && footprint.range === 0 ? from : undefined);
    if (!target) throw new MiningRuleError("Pick where to play it");
    const distance = bodyReach(from, target);
    const lanes: CavePoint[][] = [];
    switch (footprint.shape) {
        case "tile":
            if (distance === 0 || distance > footprint.range) throw new MiningRuleError("That's out of reach");
            lanes.push([target]);
            break;
        case "tunnel": {
            const dx = Math.sign(target.x - from.x);
            const dy = target.y < from.y - 1 ? -1 : target.y > from.y ? 1 : 0;
            if ((dx === 0) === (dy === 0)) throw new MiningRuleError("Aim a tunnel straight across, up or down");
            if (dx !== 0) {
                // Across: a row for the feet, the head, and each extra width above.
                for (let y = from.y; y >= from.y - footprint.width; y--) {
                    const lane: CavePoint[] = [];
                    for (let step = 1; step <= footprint.length; step++) lane.push({ x: from.x + dx * step, y });
                    lanes.push(lane);
                }
                break;
            }
            // Up or down: a second column goes left, offsets from -ceil((w-1)/2) to floor((w-1)/2).
            const start = dy < 0 ? from.y - 1 : from.y;
            const first = -Math.ceil((footprint.width - 1) / 2);
            for (let offset = first; offset < first + footprint.width; offset++) {
                const lane: CavePoint[] = [];
                for (let step = 1; step <= footprint.length; step++) lane.push({ x: from.x + offset, y: start + dy * step });
                lanes.push(lane);
            }
            break;
        }
        case "radius": {
            if (distance > footprint.range) throw new MiningRuleError("That's out of reach");
            const { radius } = footprint;
            for (let dy = -radius; dy <= radius; dy++) {
                for (let dx = -radius; dx <= radius; dx++) if (dx * dx + dy * dy <= radius * radius + radius) lanes.push([{ x: target.x + dx, y: target.y + dy }]);
            }
            break;
        }
        case "column":
            if (distance > footprint.range) throw new MiningRuleError("That's out of reach");
            for (let row = 0; row < footprint.length; row++) lanes.push([{ x: target.x, y: target.y + row }]);
            break;
    }
    return lanes.map((lane) => lane.filter((tile) => tile.y >= 0 && !onBody(from, tile.x, tile.y))).filter((lane) => lane.length > 0);
}

/** How far along a tunnel's lane `target` is (1 = beside the player), or 1 for any other footprint aimed at it; null when it can't be played there from `from`. */
function stepTo(footprint: MiningFootprint, from: CavePoint, target: CavePoint): number | null {
    let lanes: CavePoint[][];
    try {
        lanes = footprintLanes(footprint, from, target);
    } catch (error) {
        if (error instanceof MiningRuleError) return null;
        throw error;
    }
    if (footprint.shape !== "tunnel") return 1;
    for (const lane of lanes) {
        const index = lane.findIndex((tile) => tile.x === target.x && tile.y === target.y);
        if (index >= 0) return index + 1;
    }
    return null;
}

/** What walking up a tile closer to a tunnel's target is worth, in light: a tunnel started short of it digs less. */
const SHORT_TUNNEL_LIGHT = 3;

/**
 * Walks the player to where a card can be played on `target`, which is out
 * of reach from here: the cheapest place, with no fall that hurts and the
 * light left to play the card. Everything must be explored: the target, and
 * every tile the player's feet or head pass through, drops included, so a
 * card never walks them into the dark. The way stays within `walkUp.tiles`
 * of where they stand. A tunnel is started right beside its target where it
 * can be. Refused when there's no such place.
 */
function walkUp(cave: CaveReader, known: KnownReader, state: CaveRunState, footprint: MiningFootprint, cardLight: number, target: CavePoint): Walk {
    if (!known.isKnown(target.x, target.y)) throw new MiningRuleError("You haven't seen that far");
    const { tiles } = MINING.run.walkUp;
    // Above the cave is open air, never stored as known.
    const explored = (x: number, y: number) => y < 0 || known.isKnown(x, y);
    const isSafe = ({ to, damage, fall }: Edge) => {
        if (damage > 0 || reach(state, to) > tiles) return false;
        for (let y = (fall?.from.y ?? to.y) - 1; y <= to.y; y++) if (!explored(to.x, y)) return false;
        return true;
    };
    const routeTo = findRoutes(cave, known, state, { allows: isSafe });

    const span = footprint.shape === "tunnel" ? footprint.length + footprint.width : "range" in footprint ? footprint.range : 0;
    let best: { route: Route; score: number } | null = null;
    let tooDim = false;
    // A row more below: their head reaches too.
    for (let y = target.y - span; y <= target.y + span + 1; y++) {
        for (let x = target.x - span; x <= target.x + span; x++) {
            const step = stepTo(footprint, { x, y }, target);
            const route = step === null ? null : routeTo({ x, y });
            if (step === null || !route) continue;
            if (route.light + cardLight > state.light) {
                tooDim = true;
                continue;
            }
            const score = route.light + (step - 1) * SHORT_TUNNEL_LIGHT;
            if (!best || score < best.score) best = { route, score };
        }
    }
    if (!best) throw new MiningRuleError(tooDim ? "Your lamp is too low to walk over and do that" : "That's too far, or there's no explored, safe way to it");
    return walk(cave, state, best.route, () => 0);
}

/** How tough the ore at (x, y) is: its deposit's `tier`, from the band it's in. */
function oreTier(cave: CaveReader, caveId: string, x: number, y: number): number {
    const itemId = cave.deposit(x, y);
    return bandAt(CONTENT.caves[caveId]!, y).deposits.find((entry) => entry.itemId === itemId)?.tier ?? 1;
}

/** A supply item's numbers, if it is one. */
function supplyOf(itemId: string): SupplyStats | null {
    const item = CONTENT.items[itemId];
    return item?.kind === "consumable" ? (item.supply ?? null) : null;
}

/** The supply a play uses: the one asked for, or the only kind packed. */
function pickSupply(state: CaveRunState, kind: CardSupplyKind, supplyId: string | undefined): { itemId: string; stats: SupplyStats } {
    const packed = Object.entries(state.supplies).filter(([itemId, left]) => left > 0 && supplyOf(itemId)?.kind === kind);
    if (supplyId) {
        if (!packed.some(([itemId]) => itemId === supplyId)) throw new MiningRuleError("You haven't packed that, or it's not the right kind");
        return { itemId: supplyId, stats: supplyOf(supplyId)! };
    }
    if (packed.length === 0) throw new MiningRuleError(`You haven't packed a ${kind}`);
    if (packed.length > 1) throw new MiningRuleError(`Pick which ${kind} to use`);
    const itemId = packed[0]![0];
    return { itemId, stats: supplyOf(itemId)! };
}

/** A player with nothing holding them drops to wherever they land: where, and what it cost. */
function dropPlayer(cave: CaveReader, at: CavePoint): CaveFall | null {
    if (isHeld(cave, at.x, at.y)) return null;
    const landed = landing(cave, at.x, at.y);
    if (landed === null || landed === at.y) return null;
    return { from: { x: at.x, y: at.y }, to: { x: at.x, y: landed }, damage: fallDamage(cave, at.x, at.y, landed) };
}

/** The tiles a card reveals in its footprint, read before the play changes anything. */
function revealed(cave: CaveReader, known: KnownReader, from: CavePoint, reveal: MiningReveal, lanes: CavePoint[][]): CavePoint[] {
    const tiles = lanes.flat();
    if (reveal.what === "all") return tiles;
    if (reveal.what === "open") return tiles.filter(({ x, y }) => !isSolid(cave.tile(x, y)));

    // A vein: aimed at ore the player can see or a glint, then the ore joined to it, nearest first.
    const start = tiles[0];
    const visible = start && (known.isKnown(start.x, start.y) || inLamp(from, start));
    if (!start || !visible || cave.tile(start.x, start.y) !== "ore") throw new MiningRuleError("Aim it at ore you can see, or a glint");
    const vein = [start];
    const reached = new Set([pointKey(start)]);
    for (let i = 0; i < vein.length && vein.length < reveal.tiles; i++) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const next = { x: vein[i]!.x + dx, y: vein[i]!.y + dy };
            if (vein.length >= reveal.tiles || next.y < 0 || reached.has(pointKey(next)) || cave.tile(next.x, next.y) !== "ore") continue;
            reached.add(pointKey(next));
            vein.push(next);
        }
    }
    return vein;
}

/** A card play: the walk over, if its target is out of reach; the card's work on its footprint; then a physics tick and an exposure tick. */
function playCard(cave: CaveReader, known: KnownReader, start: CaveRunState, action: Extract<MiningAction, { type: "play" }>): MiningStep {
    const card = start.hand.find((entry) => entry.inventoryId === action.inventoryId);
    if (!card) throw new MiningRuleError("That card isn't in your hand");
    if (card.chargesLeft <= 0) throw new MiningRuleError("That card has faded");
    const rules = CONTENT.miningCards[card.cardId];
    if (!rules) throw new MiningRuleError("That card does nothing in a cave");
    if (rules.light > start.light) throw new MiningRuleError("Your lamp is too low for that");

    const { footprint } = rules;
    const { target } = action;
    // Not for a card played on the player or around them, nor one aimed at their own tiles.
    const aimed = footprint.shape !== "self" && !("range" in footprint && footprint.range === 0);
    const isFar = aimed && target && !onBody(start, target.x, target.y) && stepTo(footprint, start, target) === null;
    const walked = isFar ? walkUp(cave, known, start, footprint, rules.light, target) : null;
    const state = walked?.state ?? start;
    const litOnTheWay = new Set(walked?.seen.map(pointKey));
    const knownNow: KnownReader = { isKnown: (x, y) => known.isKnown(x, y) || litOnTheWay.has(pointKey({ x, y })) };

    const lanes = footprintLanes(rules.footprint, state, action.target);
    const supply = rules.uses ? pickSupply(state, rules.uses, action.supplyId) : null;
    const shown = rules.reveal ? revealed(cave, knownNow, state, rules.reveal, lanes) : [];
    const edit = new CaveEdit(cave);
    let light = state.light - rules.light;

    // Digging: the card's capability, or the charge's. Ore goes into the pack, or stays put when there's no room.
    const dug: CardPlay["dug"] = [];
    const rng = createRng(state.seed, state.draws);
    const pack = new Pack(state, rng, state.fortune + rules.fortune);
    const capability = supply?.stats.kind === "charge" ? supply.stats.capability : rules.dig;
    if (capability) {
        const method = MINING.capabilities[capability];
        const breaks = capability === "pick" ? state.pickTier : method.breaks;
        if (breaks === null) throw new MiningRuleError("You need a pickaxe in your main hand for that");
        // The toughest ore that stopped the work, for the message when nothing gave way.
        let tooTough = 0;
        for (const lane of lanes) {
            for (const { x, y } of lane) {
                const tile = edit.tile(x, y);
                const def = MINING.tiles[tile];
                // Skipped, not stopped at: open space, ore spared or left standing in a collapse, rock round the ore, loose tiles already down.
                if (!def.solid || (tile === "ore" && (method.spares || rules.leaves !== "air"))) continue;
                if (rules.only === "ore" && tile !== "ore") continue;
                if (rules.leaves !== "air" && def.physics === "falls") continue;
                // Any tool breaks rock; bare hands only loose tiles; ore only up to the method's tier.
                if (def.unbreakable || (!def.loose && breaks < 1)) break;
                if (tile === "ore") {
                    const tier = oreTier(edit, state.caveId, x, y);
                    if (tier > breaks) {
                        tooTough = Math.max(tooTough, tier);
                        break;
                    }
                    if (!pack.mine(edit, x, y)) continue;
                }
                edit.setTile(x, y, rules.leaves);
                dug.push({ x, y, tile });
            }
        }
        if (dug.length === 0) {
            if (pack.leftForRoom.length > 0) throw new MiningRuleError("Your pack is full. Drop something to make room.");
            if (tooTough > 0) throw new MiningRuleError(capability === "pick" ? `That ore needs a tier ${tooTough} pickaxe` : "That ore is too tough for this");
            throw new MiningRuleError("Nothing there gives way to that");
        }
    }

    if (supply?.stats.kind === "fuel") light = Math.min(state.maxLight, light + supply.stats.light);

    const next: CaveRunState = {
        ...state,
        light,
        draws: rng.draws(),
        haul: pack.haul,
        finds: pack.finds,
        xp: state.xp + pack.xp,
        plays: state.plays + 1,
        hand: state.hand.map((entry) => (entry === card ? { ...entry, chargesLeft: entry.chargesLeft - 1 } : entry)),
        supplies: supply ? { ...state.supplies, [supply.itemId]: state.supplies[supply.itemId]! - 1 } : state.supplies,
    };

    const step = finishTurn(edit, state, next, rules.ease, {
        cardId: card.cardId,
        dug,
        mined: pack.mined,
        found: pack.found,
        leftForRoom: pack.leftForRoom,
        placed: [],
        used: supply?.itemId ?? null,
        leaves: rules.leaves,
        revealed: shown,
    });
    if (!walked) return step;
    return { ...step, path: walked.path, rides: walked.rides, falls: [...walked.falls, ...step.falls], seen: [...walked.seen, ...step.seen] };
}

/**
 * A Build: lays a packed rope, ladder, rail, lift or platform, aimed at a tile next to
 * the player (beside their feet or head, above their head or below their
 * feet), up to the supply's length. A rope or ladder hangs from that
 * tile straight down through open space; a rope aimed above their head is
 * thrown up instead, from the player's tile, and catches on the first roof
 * or lip of a hole within its length (the way out of a pit). A rail runs from the player's own
 * tile toward it, left or right along the floor, a step up or down at a
 * time; a lift runs from the player's tile straight up or down open space,
 * taking the place of a rope or ladder there. Rails and lifts stay on known
 * tiles the player fits at and carry on along a line already there, so a kit extends it.
 * Planks go left or right of the player: aimed beside them, a flat bridge
 * at their floor's level; aimed above their head or below their feet,
 * stairs up or down (`layPlatform`). A torch is set in the tile aimed at,
 * or one of the player's own (`setTorch`). No
 * card: it costs `light.build` and is a turn, so the physics and exposure tick.
 */
function build(cave: CaveReader, known: KnownReader, state: CaveRunState, action: Extract<MiningAction, { type: "build" }>): MiningStep {
    const stats = (state.supplies[action.supplyId] ?? 0) > 0 ? supplyOf(action.supplyId) : null;
    if (!stats || (stats.kind !== "rope" && stats.kind !== "ladder" && stats.kind !== "rail" && stats.kind !== "lift" && stats.kind !== "platform" && stats.kind !== "torch")) {
        throw new MiningRuleError("You haven't packed that, or it isn't something to build");
    }
    const kind = stats.kind;
    if (MINING.run.light.build > state.light) throw new MiningRuleError("Your lamp is too low for that");
    if (kind === "torch" ? bodyReach(state, action.target) > 1 : bodyReach(state, action.target) !== 1) {
        throw new MiningRuleError(kind === "torch" ? "Set it where you stand, or next to you" : "Aim it at a tile next to you");
    }
    const dx = Math.sign(action.target.x - state.x);
    const dy = action.target.y < state.y - 1 ? -1 : action.target.y > state.y ? 1 : 0;
    if (kind === "rail" && dx === 0) throw new MiningRuleError("Lay track left or right");
    if (kind === "lift" && (dx !== 0 || dy === 0)) throw new MiningRuleError("Run a lift straight up or down");
    if (kind === "platform" && dx === 0) throw new MiningRuleError("Lay planks left or right, flat or as stairs");

    const edit = new CaveEdit(cave);
    const placed: CardPlay["placed"] = [];
    if (kind === "rope" && dx === 0 && dy === -1) {
        // Thrown up from the player's tile; it catches on the roof, or on the lip of a hole where rock starts beside it.
        const sides = (y: number) => isSolid(edit.tile(state.x - 1, y)) || isSolid(edit.tile(state.x + 1, y));
        let top: number | null = null;
        for (let y = state.y - 1; y > state.y - stats.length && y >= 0; y--) {
            if (isSolid(edit.tile(state.x, y))) {
                top = y + 1;
                break;
            }
            if (sides(y) && !sides(y + 1)) {
                top = y;
                break;
            }
        }
        if (top === null || top === state.y) throw new MiningRuleError("Nothing up there within reach for it to catch on");
        for (let y = state.y; y >= top; y--) {
            if (edit.fixture(state.x, y)) continue;
            edit.placeFixture(state.x, y, kind);
            placed.push({ x: state.x, y, fixture: kind });
        }
        if (placed.length === 0) throw new MiningRuleError("There's one hanging there already");
    } else if (kind === "rope" || kind === "ladder") {
        // Down from the tile aimed at, through open space; tiles already holding something are passed.
        const anchor = action.target;
        if (anchor.y < 0 || isSolid(edit.tile(anchor.x, anchor.y))) throw new MiningRuleError("Hang it from open space");
        for (let y = anchor.y; y < anchor.y + stats.length && !isSolid(edit.tile(anchor.x, y)); y++) {
            if (edit.fixture(anchor.x, y)) continue;
            edit.placeFixture(anchor.x, y, kind);
            placed.push({ x: anchor.x, y, fixture: kind });
        }
        if (placed.length === 0) throw new MiningRuleError("There's one hanging there already");
    } else if (kind === "torch") {
        setTorch(edit, known, action.target, placed);
    } else if (kind === "platform") {
        layPlatform(edit, known, state, dx, dy, stats.length, placed);
    } else {
        layLine(edit, known, state, kind, dx, dy, stats.length, placed);
    }

    const next: CaveRunState = {
        ...state,
        light: state.light - MINING.run.light.build,
        plays: state.plays + 1,
        supplies: { ...state.supplies, [action.supplyId]: state.supplies[action.supplyId]! - 1 },
    };
    const step = finishTurn(edit, state, next, 0, { cardId: null, dug: [], mined: [], found: [], leftForRoom: [], placed, used: action.supplyId, leaves: "air", revealed: [] });
    // A torch lights round it for good, once the physics has settled.
    if (kind === "torch") step.seen.push(...torchLight(edit, action.target).lit);
    return step;
}

/** Sets a torch at `at`, into `placed`: open, dry space the player knows, with nothing there yet and rock beside, under or over it to fix it to. */
function setTorch(edit: CaveEdit, known: KnownReader, at: CavePoint, placed: CardPlay["placed"]) {
    const tile = edit.tile(at.x, at.y);
    if (at.y < 0 || !known.isKnown(at.x, at.y) || (tile !== "air" && tile !== "platform")) throw new MiningRuleError("Set a torch in open, dry space");
    if (edit.fixture(at.x, at.y)) throw new MiningRuleError("There's something there already");
    const fixed = [[0, 1], [-1, 0], [1, 0], [0, -1]].some(([dx, dy]) => isSolid(edit.tile(at.x + dx!, at.y + dy!)));
    if (!fixed) throw new MiningRuleError("A torch needs rock beside it to fix it to");
    edit.placeFixture(at.x, at.y, "torch");
    placed.push({ ...at, fixture: "torch" });
}

/**
 * Lays planks from beside the player, heading `dx`, into `placed`: flat at
 * the level of the floor under them (`dy` 0), or stairs a tile up or down for
 * each tile across. Each goes into open air the player knows, with room to
 * stand on it, and stops at the first tile that isn't. Planks already there
 * are passed over.
 */
function layPlatform(edit: CaveEdit, known: KnownReader, from: CavePoint, dx: number, dy: number, length: number, placed: CardPlay["placed"]) {
    let passed = false;
    for (let step = 1; placed.length < length && step <= MINING.run.ride.maxTiles; step++) {
        const at = { x: from.x + dx * step, y: from.y + 1 + dy * step };
        if (at.y < 1 || !known.isKnown(at.x, at.y)) break;
        const tile = edit.tile(at.x, at.y);
        if (tile === "platform") {
            passed = true;
            continue;
        }
        if (tile !== "air" || !fits(edit, at.x, at.y - 1)) break;
        edit.setTile(at.x, at.y, "platform");
        placed.push({ ...at, fixture: "platform" });
    }
    if (placed.length === 0) throw new MiningRuleError(passed ? "There are planks there already, and no room to lay more" : "Planks go into open air: stand at the edge");
}

/** Lays a rail or lift from the player's tile, heading (dx, dy), into `placed`. */
function layLine(edit: CaveEdit, known: KnownReader, from: CavePoint, kind: TransportKind, dx: number, dy: number, length: number, placed: CardPlay["placed"]) {
    // The player rides it, so the line keeps to tiles they fit at.
    const open = (point: CavePoint) => point.y >= 0 && fits(edit, point.x, point.y) && known.isKnown(point.x, point.y);
    const floored = (point: CavePoint) => isSolid(edit.tile(point.x, point.y + 1));
    // A tile already on this kind of line is passed over; a torch, or any other fixture on a rail's way, stops it, and a lift takes a rope's or ladder's place.
    const lay = (point: CavePoint) => {
        const there = edit.fixture(point.x, point.y);
        if (there === kind) return true;
        if (there && (kind === "rail" || there === "torch")) return false;
        edit.placeFixture(point.x, point.y, kind);
        placed.push({ ...point, fixture: kind });
        return true;
    };

    let at: CavePoint = { x: from.x, y: from.y };
    if (kind === "rail" && !floored(at)) throw new MiningRuleError("Lay track on solid ground");
    if (!lay(at)) throw new MiningRuleError("Something's in the way");
    for (let steps = 0; placed.length < length && steps < MINING.run.ride.maxTiles; steps++) {
        let next: CavePoint | null = null;
        if (kind === "lift") next = { x: at.x, y: at.y + dy };
        else {
            const across = { x: at.x + dx, y: at.y };
            const down = { x: across.x, y: at.y + 1 };
            const up = { x: across.x, y: at.y - 1 };
            if (open(across) && floored(across)) next = across;
            else if (open(across) && open(down) && floored(down)) next = down;
            else if (!open(across) && isSolid(edit.tile(across.x, across.y)) && open(up) && floored(up)) next = up;
        }
        if (!next || !open(next) || !lay(next)) break;
        at = next;
    }
    if (placed.length === 0) throw new MiningRuleError(kind === "rail" ? "There's track there already, and no room to lay more" : "There's a lift there already, and no room to run it further");
}

/** What a turn's own work did, before the physics and exposure tick fill in the rest. */
type TurnWork = Omit<CardPlay, "moves" | "hit" | "exposure" | "exposureHit">;

/**
 * The end of a turn (a card play or a Build): the player drops if nothing
 * holds them, the physics ticks, then exposure, which `ease` takes off.
 * `next` is the state after the turn's own work, before any of that.
 */
function finishTurn(edit: CaveEdit, state: CaveRunState, next: CaveRunState, ease: number, work: TurnWork): MiningStep {
    // Dug out from under them, they drop before the rubble does; then again if the tick left them nothing to hold.
    const falls: CaveFall[] = [];
    const settle = () => {
        const fall = dropPlayer(edit, next);
        if (!fall) return;
        falls.push(fall);
        next = { ...next, ...fall.to, hp: next.hp - fall.damage, moved: next.moved + fall.to.y - fall.from.y, deepest: Math.max(next.deepest, fall.to.y) };
    };
    settle();
    const tick = tickPhysics(edit, [...state.unsettled, ...unsettledAround(work.dug)], next, state.plays);
    next = { ...next, hp: next.hp - tick.hit, unsettled: tick.unsettled };
    settle();

    // Exposure: the band's, plus gas breathed, up to the max; a safe turn eases it off, and so may the card. At the max, it hurts.
    const { exposure } = MINING.run;
    const inGas = edit.tile(next.x, next.y) === "gas" || edit.tile(next.x, next.y - 1) === "gas";
    const gained = bandAt(CONTENT.caves[state.caveId]!, next.y).exposure + (inGas ? exposure.inGas : 0);
    const ticked = gained > 0 ? Math.min(exposure.max, next.exposure + gained) : Math.max(0, next.exposure - exposure.recover);
    const exposureAfter = Math.max(0, ticked - ease);
    const exposureHit = exposureAfter >= exposure.max ? exposure.hpAtMax : 0;
    const play: CardPlay = { ...work, moves: tick.moves, hit: tick.hit, exposure: exposureAfter - next.exposure, exposureHit };
    next = { ...next, exposure: exposureAfter, hp: next.hp - exposureHit };

    // What the player now knows: what they broke, what the card showed, what they built, and the lamp where they ended up.
    const seen = new Seen();
    seen.add(work.dug);
    seen.add(work.revealed);
    seen.add(work.placed);
    seen.light(edit, next);

    if (next.hp <= 0) next = knockedOut(next);
    return { state: next, path: [], falls, rides: [], play, edits: edit.edits(), seen: seen.list() };
}

const between = (rng: Rng, { min, max }: { min: number; max: number }) => min + Math.floor(rng.next() * (max - min + 1));

/** The pack through one card play: ore mined into it while there's room, and the finds that come with it. */
class Pack {
    readonly haul: Record<string, number>;
    readonly finds: CarriedFind[];
    readonly mined: CardPlay["mined"] = [];
    readonly found: string[] = [];
    readonly leftForRoom: CavePoint[] = [];
    /** Mining XP from the ore mined. */
    xp = 0;
    private weight: number;

    private readonly state: CaveRunState;
    private readonly rng: Rng;
    private readonly fortune: number;

    constructor(state: CaveRunState, rng: Rng, fortune: number) {
        this.state = state;
        this.rng = rng;
        this.fortune = fortune;
        this.haul = { ...state.haul };
        this.finds = [...state.finds];
        this.weight = packWeight(state);
    }

    /**
     * Mines the ore at (x, y) if one of its deposit fits: the whole roll goes
     * in, even past capacity, and its finds come with it. False, and the ore
     * stays, when there's no room.
     */
    mine(cave: CaveEdit, x: number, y: number): boolean {
        const itemId = cave.deposit(x, y);
        if (!itemId) return true;
        if (this.weight + itemWeight(itemId) > this.state.capacity) {
            this.leftForRoom.push({ x, y });
            return false;
        }
        const def = CONTENT.caves[this.state.caveId]!;
        const bandIndex = def.bands.indexOf(bandAt(def, y));
        const band = def.bands[bandIndex]!;
        const entry = band.deposits.find((deposit) => deposit.itemId === itemId)!;
        const quantity = withFortune(between(this.rng, entry.quantity), this.fortune, this.rng);
        this.haul[itemId] = (this.haul[itemId] ?? 0) + quantity;
        this.weight += quantity * itemWeight(itemId);
        this.xp += entry.xp;
        this.mined.push({ x, y, itemId, quantity });
        cave.takeDeposit(x, y, entry.regrowHours ?? MINING.run.regrowHours);
        for (const find of band.finds) {
            if (!this.rng.chance(find.chance)) continue;
            this.finds.push({ itemId: find.itemId, band: bandIndex });
            this.found.push(find.itemId);
            this.weight += itemWeight(find.itemId);
        }
        return true;
    }
}

/** A small binary heap, cheapest first. */
class MinQueue<T> {
    private items: { value: T; cost: number }[] = [];

    get size() {
        return this.items.length;
    }

    push(value: T, cost: number) {
        const { items } = this;
        items.push({ value, cost });
        let i = items.length - 1;
        while (i > 0) {
            const parent = (i - 1) >> 1;
            if (items[parent]!.cost <= items[i]!.cost) break;
            [items[parent], items[i]] = [items[i]!, items[parent]!];
            i = parent;
        }
    }

    pop(): T | undefined {
        const { items } = this;
        const top = items[0];
        const last = items.pop();
        if (items.length > 0 && last) {
            items[0] = last;
            let i = 0;
            for (;;) {
                const left = i * 2 + 1;
                const right = left + 1;
                let smallest = i;
                if (left < items.length && items[left]!.cost < items[smallest]!.cost) smallest = left;
                if (right < items.length && items[right]!.cost < items[smallest]!.cost) smallest = right;
                if (smallest === i) break;
                [items[smallest], items[i]] = [items[i]!, items[smallest]!];
                i = smallest;
            }
        }
        return top?.value;
    }
}
