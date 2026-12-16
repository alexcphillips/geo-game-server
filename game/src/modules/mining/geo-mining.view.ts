import type { GeoCardPlay, GeoCavePack, GeoCaveRunView, GeoCaveSurvey, GeoCaveWindow, GeoMiningHandCard } from "@geo/shared";
import { CONTENT, MINING } from "../../content";
import { SET_PIECE_LEGEND, type CaveDef, type TileMaterial } from "../../content/mining";
import { bandAt, type CaveReader } from "../../mining/cave-chunks";
import { lampLight, torchLight, type KnownReader } from "../../mining/cave-knowledge";
import { itemWeight, packWeight, type CardPlay, type CaveRunState, type MiningStep } from "../../mining/cave-run";

/** Each tile's character in the set-piece legend, for the window. */
const TILE_CHARS = Object.fromEntries(
    Object.entries(SET_PIECE_LEGEND).flatMap(([char, meaning]) => (meaning === "keep" || meaning === "start" ? [] : [[meaning, char]])),
) as Record<TileMaterial, string>;

/** A tile the player doesn't know yet. */
const UNKNOWN = " ";

/** The known tiles in `view` around the player, what known ore holds, and the glints of the lamp and the torches in view. */
export function caveWindow(cave: CaveReader, known: KnownReader, x: number, y: number): GeoCaveWindow {
    const { width, height } = MINING.run.view;
    const left = x - (width - 1) / 2;
    const top = y - (height - 1) / 2;
    const rows: string[] = [];
    const fixtures: GeoCaveWindow["fixtures"] = [];
    const ores: GeoCaveWindow["ores"] = [];
    for (let row = top; row < top + height; row++) {
        let line = "";
        for (let column = left; column < left + width; column++) {
            if (!known.isKnown(column, row)) {
                line += UNKNOWN;
                continue;
            }
            const tile = cave.tile(column, row);
            line += TILE_CHARS[tile];
            const fixture = cave.fixture(column, row);
            if (fixture) fixtures.push({ x: column, y: row, kind: fixture });
            const itemId = tile === "ore" ? cave.deposit(column, row) : null;
            if (itemId) ores.push({ x: column, y: row, itemId, name: CONTENT.items[itemId]?.name ?? itemId });
        }
        rows.push(line);
    }
    const glints = new Map<string, GeoCaveWindow["glints"][number]>();
    const lights = [lampLight(cave, { x, y }), ...fixtures.filter((fixture) => fixture.kind === "torch").map((torch) => torchLight(cave, torch))];
    for (const glint of lights.flatMap((light) => light.glints)) {
        if (!known.isKnown(glint.x, glint.y)) glints.set(`${glint.x},${glint.y}`, { x: glint.x, y: glint.y });
    }
    return { x: left, y: top, rows, fixtures, glints: [...glints.values()], ores };
}

function handView(state: CaveRunState): GeoMiningHandCard[] {
    return state.hand.flatMap((card) => {
        const rules = CONTENT.miningCards[card.cardId];
        if (!rules) return [];
        const name = CONTENT.cards[card.cardId]?.name ?? card.cardId;
        return [{ inventoryId: card.inventoryId, itemId: card.itemId, cardId: card.cardId, name, chargesLeft: card.chargesLeft, light: rules.light, footprint: rules.footprint, dig: rules.dig, uses: rules.uses }];
    });
}

function packView(state: CaveRunState): GeoCavePack {
    const finds = new Map<string, number>();
    for (const find of state.finds) finds.set(find.itemId, (finds.get(find.itemId) ?? 0) + 1);
    const withWeight = ([itemId, quantity]: [string, number]) => ({ itemId, quantity, weight: itemWeight(itemId) });
    return {
        weight: packWeight(state),
        capacity: state.capacity,
        haul: Object.entries(state.haul).map(withWeight),
        finds: [...finds].map(withWeight),
        chests: state.chests ?? [],
    };
}

/** Carried, or carried out on an earlier Run. */
const hasChest = (state: CaveRunState, depth: number) => [...(state.chests ?? []), ...(state.chestsTaken ?? [])].includes(depth);

function playView(play: CardPlay, known: KnownReader): GeoCardPlay {
    const sees = (point: { x: number; y: number }) => known.isKnown(point.x, point.y);
    return {
        ...play,
        dug: play.dug.map(({ tile, ...point }) => ({ ...point, tile: TILE_CHARS[tile] })),
        leaves: TILE_CHARS[play.leaves],
        placed: play.placed.map(({ fixture, ...point }) => ({ ...point, kind: fixture })),
        moves: play.moves.filter((move) => sees(move.from) || sees(move.to)).map((move) => ({ ...move, tile: TILE_CHARS[move.tile] })),
    };
}

/**
 * A cave Run as the app sees it: only what the player knows (`known`, with
 * the step's `seen` already learned). `step` is the one just taken, if any;
 * `deepest` the player's deepest in this cave before the Run; `coinsLost`
 * the purse a death took.
 */
export function toCaveRunView(
    id: string,
    cave: CaveReader,
    known: KnownReader,
    state: CaveRunState,
    deepest: number,
    step?: Pick<MiningStep, "path" | "falls" | "rides" | "play">,
    coinsLost = 0,
): GeoCaveRunView {
    const def = CONTENT.caves[state.caveId]!;
    return {
        id,
        caveId: state.caveId,
        caveName: def.name,
        position: { x: state.x, y: state.y },
        band: bandAt(def, state.y).name,
        light: state.light,
        maxLight: state.maxLight,
        lamp: { radius: MINING.run.lamp.radius },
        torch: { radius: MINING.run.torch.radius },
        buildLight: MINING.run.light.build,
        health: { current: state.hp, max: state.maxHp },
        exposure: { kind: def.exposure, name: MINING.exposure[def.exposure].name, current: state.exposure, max: MINING.run.exposure.max },
        pickTier: state.pickTier,
        hand: handView(state),
        supplies: Object.entries(state.supplies).filter(([, quantity]) => quantity > 0).flatMap(([itemId, quantity]) => {
            const item = CONTENT.items[itemId];
            return item?.kind === "consumable" && item.supply ? [{ itemId, name: item.name, kind: item.supply.kind, quantity }] : [];
        }),
        deepest: Math.max(deepest, state.deepest),
        pack: packView(state),
        nextChestDepth: def.depthChests.map((chest) => chest.depth).find((depth) => !hasChest(state, depth)) ?? null,
        xp: state.xp,
        window: caveWindow(cave, known, state.x, state.y),
        path: step?.path ?? [],
        falls: step?.falls ?? [],
        rides: step?.rides ?? [],
        play: step?.play ? playView(step.play, known) : null,
        // A Run that ended before depth chests has none.
        outcome: state.result && { ...state.result, chests: state.result.chests ?? [], lostChests: state.result.lostChests ?? [], coinsLost },
    };
}

const itemName = (itemId: string) => CONTENT.items[itemId]?.name ?? itemId;

/** A cave type for the mining hotspot GUI's survey report, with how the player left their cave of it (null before their first Run) and the depths of the chests they've carried out. */
export function toCaveSurvey(cave: CaveDef, yours: GeoCaveSurvey["yours"], chestsTaken: number[] = []): GeoCaveSurvey {
    return {
        id: cave.id,
        name: cave.name,
        description: cave.description,
        role: cave.role,
        exposure: { kind: cave.exposure, name: MINING.exposure[cave.exposure].name, max: MINING.run.exposure.max },
        bands: cave.bands.map((band) => {
            const total = band.deposits.reduce((sum, entry) => sum + entry.weight, 0);
            return {
                name: band.name,
                fromDepth: band.fromDepth,
                exposure: band.exposure,
                deposits: band.deposits.map((entry) => ({ itemId: entry.itemId, name: itemName(entry.itemId), share: total > 0 ? entry.weight / total : 0, quantity: entry.quantity, tier: entry.tier })),
                finds: band.finds.map((entry) => ({ itemId: entry.itemId, name: itemName(entry.itemId), chance: entry.chance })),
            };
        }),
        chests: cave.depthChests.map((chest) => ({ depth: chest.depth, taken: chestsTaken.includes(chest.depth) })),
        yours,
    };
}
