import { geoFishingActivity, type GeoFishingAction, type GeoFishingRunView } from "@geo/shared";
import { CHUM_BAIT_IDS, CONTENT, FARMING } from "../../../../game/src/content";
import { fishItemId, isFishingCardId, qualityFishItemId, type RodDef } from "../../../../game/src/content/fishing";
import { FISHING_POWER_STAT } from "../../../../game/src/engine/engine.types";
import { randomSeed } from "../../../../game/src/engine/rng";
import { applyModifiers } from "../../../../game/src/engine/stats";
import { seededLookup } from "../../../../game/src/farming/farm";
import { fishingOdds } from "../../../../game/src/fishing/fishing";
import {
    FishingRuleError,
    newFishingState,
    stepFishing,
    timeOfDay,
    type CastBait,
    type FishingHandCard,
    type FishingSetup,
    type FishingState,
} from "../../../../game/src/fishing/fishing-run";
import { AppError } from "../../../../game/src/http/AppError";
import { toFishingView } from "../../../../game/src/modules/fishing/geo-fishing.view";
import type { World } from "../../app";
import type { Db } from "../../db/db";
import { assertNotInDungeon } from "../dungeon-runs/dungeon-runs.fights";
import { endOpenForaging } from "../foraging/foraging.repository";
import { assertNotInCave } from "../mining/mining.repository";
import * as playerRepository from "../player/player.repository";
import { endStaleRun, findLiveRun, openCombatRun } from "../runs/runs.repository";
import { FIND_RUN, INSERT_RUN, UPDATE_RUN, UPDATE_RUN_STATE } from "../runs/runs.sql.ts";
import type { RunRecord } from "../runs/runs.types";
import { autoSwap } from "../wardrobe/wardrobe.repository";
import { ALWAYS_SEA_CREATURES, FARM_WEATHER_SEED } from "./fishing.sql.ts";

/**
 * Fishing Runs.
 * They share the `runs` table with combat, with their own state. Each
 * function runs inside the caller's transaction.
 */

type FishingRunRow = { id: string; status: string; state: FishingState };

/** The player's fishing hand, as the Run plays it: fishing cards with charges left. */
function loadHand(db: Db, playerId: string): FishingHandCard[] {
    const byId = new Map(playerRepository.findInventory(db, playerId).map((row) => [row.id, row]));
    return playerRepository.findHand(db, playerId, "fishing").flatMap((id): FishingHandCard[] => {
        const row = byId.get(id);
        const item = row ? CONTENT.items[row.item_id] : undefined;
        if (!row || item?.kind !== "card" || !isFishingCardId(item.cardId) || (row.charges_left ?? 0) <= 0) return [];
        return [{ inventoryId: row.id, itemId: item.id, cardId: item.cardId, chargesLeft: row.charges_left ?? 0 }];
    });
}

/** The rod in the player's main hand. Refused without one: you can't fish without a rod. */
function loadRod(db: Db, playerId: string): RodDef {
    const slot = playerRepository.findEquipment(db, playerId).find((row) => row.slot === "mainHand");
    const row = slot ? playerRepository.findInventoryRow(db, playerId, slot.inventory_id) : null;
    const item = row ? CONTENT.items[row.item_id] : undefined;
    if (item?.kind !== "equipment" || !item.rod) {
        throw AppError.badRequest("Hold a fishing rod in your main hand: save a loadout with one in the Wardrobe and it's worn when you fish. The Angler sells rods.");
    }
    return { name: item.name, ...item.rod };
}

/**
 * Rod, Fishing Power and odds, from the equipped rod, the player's level and
 * every modifier they have. An admin's testing switch makes every bite a sea
 * creature.
 */
function loadSetup(db: Db, playerId: string, utcOffsetMinutes = 0): FishingSetup {
    const rod = loadRod(db, playerId);
    const fishingLevel = playerRepository.findSkillLevels(db, playerId).fishing ?? 1;
    const modifiers = [...playerRepository.playerModifiers(db, playerId), ...playerRepository.mealModifiersFor(db, playerId, "fishing")];
    const odds = fishingOdds(modifiers);
    const testing = db.one<{ always: number }>(ALWAYS_SEA_CREATURES, playerId);
    const now = Date.now();
    const power = rod.power + fishingLevel + Math.round(applyModifiers(0, modifiers, FISHING_POWER_STAT));
    const conditions = { time: timeOfDay(now, utcOffsetMinutes), weather: seededLookup(weatherSeed(db, playerId), FARMING)(now) };
    return { rod, power, seaCreatureChance: testing?.always ? 1 : odds.seaCreatureChance, fish: CONTENT.fish, conditions };
}

/**
 * The player's own sky: their farm's weather seed, so fishing and the farm
 * share one forecast. Before they have a farm, one made from their id.
 */
function weatherSeed(db: Db, playerId: string): number {
    const seed = db.one<{ seed: number | null }>(FARM_WEATHER_SEED, playerId)?.seed;
    if (typeof seed === "number") return seed;
    let hash = 0;
    for (const char of playerId) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0;
    return hash;
}

/** The bait the next cast takes: the first packed, or null for a bare hook. */
function nextBait(db: Db, playerId: string): { bait: CastBait; slot: { slot: number; itemId: string; from: number } | null } {
    const packed = playerRepository
        .findBait(db, playerId)
        .contents.filter((entry) => entry.quantity > 0 && CONTENT.items[entry.itemId])
        .sort((a, b) => a.slot - b.slot)[0];
    if (!packed) return { bait: null, slot: null };
    const item = CONTENT.items[packed.itemId];
    const scent = item?.kind === "consumable" && item.bait ? item.bait.scent : 1;
    return { bait: { itemId: packed.itemId, chum: CHUM_BAIT_IDS.has(packed.itemId), scent }, slot: { slot: packed.slot, itemId: packed.itemId, from: packed.quantity } };
}

/** Saves a step; `status` only when it ends the Run (setting it rewrites an index entry). */
const saveRun = (db: Db, id: string, state: FishingState, status: "active" | "left") =>
    status === "active"
        ? db.run(UPDATE_RUN_STATE, JSON.stringify(state), Date.now(), id)
        : db.run(UPDATE_RUN, id, JSON.stringify(state), status, null, null, Date.now());

/**
 * Opens a fishing Run at the spot `placeId`, with its activity now, or
 * resumes the one already open (which keeps the activity it opened with).
 * A tree being worked is walked away from. Refused mid-fight, or with no
 * fishing cards in hand.
 */
export function startFishing(world: World, playerId: string, placeId: string, utcOffsetMinutes = 0): GeoFishingRunView {
    const { db } = world;
    let active = findLiveRun(db, playerId);
    // Walking off from a tree to fish leaves it; a cave has to be walked out of.
    assertNotInCave(active);
    if (active?.kind === "foraging") {
        endOpenForaging(db, active);
        active = undefined;
    }
    if (active && active.kind !== "fishing") throw AppError.badRequest("You're in a fight. Finish or flee it first.");
    if (!active) assertNotInDungeon(db, playerId);
    // Before the rod is read: auto-swap puts on the fishing loadout, a Run
    // being resumed included (say, combat gear worn since).
    autoSwap(db, playerId, { activity: "fishing" });
    const setup = loadSetup(db, playerId, utcOffsetMinutes);
    const upcoming = nextBait(db, playerId).bait;
    if (active) {
        // The phone's clock as it is now, for the rest of the Run.
        const resumed = { ...(JSON.parse(active.state) as FishingState), utcOffsetMinutes };
        saveRun(db, active.id, resumed, "active");
        return toFishingView(active.id, resumed, setup, upcoming);
    }

    const hand = loadHand(db, playerId);
    if (hand.length === 0) throw AppError.badRequest("Your fishing hand is empty. The Angler sells fishing cards.");
    const state = { ...newFishingState(geoFishingActivity(placeId, Date.now()), hand, randomSeed()), utcOffsetMinutes };
    const id = crypto.randomUUID();
    db.run(INSERT_RUN, id, playerId, "fishing", "[]", null, JSON.stringify(state), 0, null, null, null, null, null, Date.now());
    return toFishingView(id, state, setup, upcoming);
}

/**
 * One step: cast, wait, strike, a card… Saved with what it costs and gives
 * in one transaction: bait off the hook, card charges, and a landed fish into
 * the inventory with its fishing XP. Fighting a sea creature leaves the spot
 * and starts its combat Run; if that's refused (say, an empty combat hand),
 * nothing changes and the creature is still on the line.
 */
export function actFishing(world: World, playerId: string, runId: string, action: GeoFishingAction): GeoFishingRunView {
    const { db } = world;
    endStaleRun(db, playerId);
    const row = findOpenRun(db, playerId, runId);
    // Gear changed mid-Run: auto-swap puts the fishing loadout back on.
    autoSwap(db, playerId, { activity: "fishing" });
    const setup = loadSetup(db, playerId, row.state.utcOffsetMinutes ?? 0);

    // A cast takes the first packed bait, unless a perk saves it. None
    // packed: a bare hook (commons only, see CastBait).
    const packed = action.type === "cast" ? nextBait(db, playerId) : { bait: null, slot: null };
    const bait: CastBait = packed.bait;
    const baitSlot = packed.slot;

    let after: FishingState;
    try {
        after = stepFishing(row.state, action, setup, bait);
    } catch (error) {
        if (error instanceof FishingRuleError) throw AppError.badRequest(error.message);
        throw error;
    }

    if (baitSlot) {
        const odds = fishingOdds([...playerRepository.playerModifiers(db, playerId), ...playerRepository.mealModifiersFor(db, playerId, "fishing")]);
        if (!(Math.random() < odds.baitSaveChance)) playerRepository.useBait(db, playerId, baitSlot);
    }
    // The cast uses one of a fishing meal's casts, after it's had its say on the bait.
    if (action.type === "cast") playerRepository.spendMealOn(db, playerId, "fishing");

    for (const card of after.hand) {
        const previous = row.state.hand.find((entry) => entry.inventoryId === card.inventoryId);
        if (previous && previous.chargesLeft !== card.chargesLeft) {
            playerRepository.setCharges(db, playerId, card.inventoryId, card.chargesLeft);
        }
    }

    // The cast just ended with a catch: into the inventory, with its XP.
    const landed = after.phase === "over" && row.state.phase !== "over" ? after.result : null;
    if (landed?.kind === "landed") {
        const fish = CONTENT.fish[landed.fishId];
        if (!fish) throw new Error(`Unknown fish "${landed.fishId}"`);
        const itemId = landed.tier ? qualityFishItemId(fish.id, landed.tier) : fishItemId(fish.id);
        playerRepository.grantItems(db, playerId, [{ itemId, quantity: 1 }]);
        landed.xp = playerRepository.addSkillXp(db, playerId, "fishing", fish.xp);
    }

    if (landed?.kind === "creature") {
        saveRun(db, row.id, after, "left");
        openCombatRun(world, playerId, { enemyId: landed.enemyId, spawnId: null });
        return toFishingView(row.id, after, setup);
    }

    saveRun(db, row.id, after, "active");
    return toFishingView(row.id, after, setup, nextBait(db, playerId).bait);
}

/** Leaves the spot: the Run ends, and the fishing hand is free to change again. */
export function leaveFishing(world: World, playerId: string, runId: string) {
    const row = findOpenRun(world.db, playerId, runId);
    saveRun(world.db, row.id, row.state, "left");
}

/** Ends an open fishing Run, e.g. walking off to start a fight. */
export function endOpenFishing(db: Db, row: Pick<RunRecord, "id" | "kind" | "state">) {
    if (row.kind === "fishing") db.run(UPDATE_RUN, row.id, row.state, "left", null, null, Date.now());
}

function findOpenRun(db: Db, playerId: string, runId: string): FishingRunRow {
    const record = db.one<RunRecord>(FIND_RUN, runId, playerId);
    if (!record || record.kind !== "fishing") throw AppError.notFound("Fishing Run not found");
    if (record.status !== "active") throw AppError.badRequest("You've left that spot");
    return { id: record.id, status: record.status, state: JSON.parse(record.state) as FishingState };
}
