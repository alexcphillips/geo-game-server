import type { GeoForagingAction, GeoForagingRunView, GeoForagingTreeView } from "@geo/shared";
import { CONTENT, FORAGING } from "../../../../game/src/content";
import type { AxeStats } from "../../../../game/src/content/foraging";
import { FORAGING_FATIGUE_STAT, FORAGING_FORTUNE_STAT } from "../../../../game/src/engine/engine.types";
import { randomSeed } from "../../../../game/src/engine/rng";
import { applyModifiers } from "../../../../game/src/engine/stats";
import {
    canPlayAny,
    ForagingRuleError,
    newForagingState,
    resumeForagingState,
    rollTree,
    stepForaging,
    treeProgress,
    untouchedTree,
    type ForagingAction,
    type ForagingHandCard,
    type ForagingSetup,
    type ForagingState,
    type RolledTree,
    type TreeProgress,
} from "../../../../game/src/foraging/foraging-run";
import { AppError } from "../../../../game/src/http/AppError";
import { toForagingRunView, toTreeView } from "../../../../game/src/modules/foraging/geo-foraging.view";
import type { World } from "../../app";
import type { Db } from "../../db/db";
import { assertNotInDungeon } from "../dungeon-runs/dungeon-runs.fights";
import { endOpenFishing } from "../fishing/fishing.repository";
import { assertNotInCave } from "../mining/mining.repository";
import * as playerRepository from "../player/player.repository";
import { findLiveRun } from "../runs/runs.repository";
import { FIND_RUN, INSERT_RUN, UPDATE_RUN, UPDATE_RUN_STATE } from "../runs/runs.sql.ts";
import type { RunRecord } from "../runs/runs.types";
import { autoSwap } from "../wardrobe/wardrobe.repository";
import { DELETE_EXPIRED_TREES, FIND_TREE, PUT_TREE, SAVE_PROGRESS } from "./foraging.sql.ts";

/**
 * Foraging Runs and the saved trees they're played on.
 *
 * A tree is rolled the first time a player looks at a place and saved for
 * them there (`foraging_trees`) for 24 h, or until it falls (or a Run on it
 * ends out of Fatigue), when a new one takes its place. The axe stays worn
 * for the whole Run: changing the main hand is refused while one is open
 * (player.controller setEquipment). Walking away saves the tree as the work left it, and the
 * next Run picks up from there with whatever hand the player brings.
 *
 * Runs share the `runs` table; their state is a `StoredRun`. The haul goes
 * into the inventory when the Run ends, in one transaction with its XP and
 * the tree's save, so a Run left open is ended as a walk-away (never lost)
 * by `endOpenForaging`: findLiveRun calls it once one has gone stale. Each
 * function runs inside the caller's transaction.
 */

/** A foraging Run's `runs.state`: the engine's state, and what the Worker keeps beside it. */
type StoredRun = { placeId: string; axe: { itemId: string; name: string }; run: ForagingState };

type SavedTree = { tree: RolledTree; progress: TreeProgress | null; expiresAt: number };

const HOUR_MS = 3_600_000;

/** The player's foraging hand, as the Run plays it: foraging cards with charges left. */
function loadHand(db: Db, playerId: string): ForagingHandCard[] {
    const byId = new Map(playerRepository.findInventory(db, playerId).map((row) => [row.id, row]));
    return playerRepository.findHand(db, playerId, "foraging").flatMap((id): ForagingHandCard[] => {
        const row = byId.get(id);
        const item = row ? CONTENT.items[row.item_id] : undefined;
        if (!row || item?.kind !== "card" || !CONTENT.foragingCards[item.cardId] || (row.charges_left ?? 0) <= 0) return [];
        return [{ inventoryId: row.id, itemId: item.id, cardId: item.cardId, chargesLeft: row.charges_left ?? 0 }];
    });
}

/** The axe in the player's main hand. Refused without one. */
function loadAxe(db: Db, playerId: string): { itemId: string; name: string; stats: AxeStats } {
    const slot = playerRepository.findEquipment(db, playerId).find((row) => row.slot === "mainHand");
    const row = slot ? playerRepository.findInventoryRow(db, playerId, slot.inventory_id) : null;
    const item = row ? CONTENT.items[row.item_id] : undefined;
    if (item?.kind !== "equipment" || !item.axe) {
        throw AppError.badRequest("Hold an axe in your main hand: save a loadout with one in the Wardrobe and it's worn when you forage.");
    }
    return { itemId: item.id, name: item.name, stats: item.axe };
}

/** The player's tree at a place, rolled and saved if there's none (or it's had its time). */
function savedTree(db: Db, playerId: string, placeId: string, now: number): SavedTree {
    const row = db.one<{ tree: string; progress: string | null; expires_at: number }>(FIND_TREE, playerId, placeId);
    if (row && row.expires_at > now) {
        return { tree: JSON.parse(row.tree) as RolledTree, progress: row.progress ? (JSON.parse(row.progress) as TreeProgress) : null, expiresAt: row.expires_at };
    }
    return plantTree(db, playerId, placeId, now);
}

/** A new tree at the place, replacing the one there; the player's other expired trees go with it. */
function plantTree(db: Db, playerId: string, placeId: string, now: number): SavedTree {
    const tree = rollTree(randomSeed());
    const expiresAt = now + FORAGING.savedTreeHours * HOUR_MS;
    db.run(PUT_TREE, playerId, placeId, JSON.stringify(tree), expiresAt);
    db.run(DELETE_EXPIRED_TREES, playerId, now);
    return { tree, progress: null, expiresAt };
}

const parseStored = (record: Pick<RunRecord, "state">) => JSON.parse(record.state) as StoredRun;

const view = (id: string, stored: StoredRun): GeoForagingRunView => toForagingRunView(id, stored.placeId, stored.axe, stored.run);

/** The open foraging Run, if the live Run is one. */
function liveForaging(db: Db, playerId: string): { record: RunRecord; stored: StoredRun } | null {
    const record = findLiveRun(db, playerId);
    return record?.kind === "foraging" ? { record, stored: parseStored(record) } : null;
}

/** The tree at a place, for the pre-Run menu: rolled and saved the first time it's looked at. */
export function lookAtTree(db: Db, playerId: string, placeId: string, now = Date.now()): GeoForagingTreeView {
    const live = liveForaging(db, playerId);
    const open = live && live.stored.placeId === placeId ? live : null;
    const saved = savedTree(db, playerId, placeId, now);
    const tree = open ? open.stored.run.tree : saved.tree;
    const progress = open ? treeProgress(open.stored.run) : saved.progress;
    const shown = progress ?? untouchedTree(tree);
    return {
        placeId,
        tree: toTreeView(tree, shown),
        progress: progress && { fatigue: progress.fatigue, maxFatigue: progress.maxFatigue, turn: progress.turn },
        expiresAt: new Date(saved.expiresAt).toISOString(),
        runId: open?.record.id ?? null,
    };
}

/**
 * Opens a foraging Run on the place's tree, or resumes the one open there. A
 * Run open at another place is walked away from, and a fishing spot left,
 * first; a fight refuses. The axe is the one worn now (after auto-swap),
 * fixed for the Run.
 */
export function startForaging(world: World, playerId: string, placeId: string, now = Date.now()): GeoForagingRunView {
    const { db } = world;
    const active = findLiveRun(db, playerId);
    if (active?.kind === "foraging") {
        const stored = parseStored(active);
        if (stored.placeId === placeId) return view(active.id, stored);
        endOpenForaging(db, active);
    } else if (active?.kind === "fishing") {
        endOpenFishing(db, active);
    } else if (active) {
        assertNotInCave(active);
        throw AppError.badRequest("You're in a fight. Finish or flee it first.");
    }
    assertNotInDungeon(db, playerId);

    autoSwap(db, playerId, { activity: "foraging" });
    const axe = loadAxe(db, playerId);
    const hand = loadHand(db, playerId);
    if (hand.length === 0) throw AppError.badRequest("Your foraging hand is empty. Put some foraging cards in it first.");
    const modifiers = [...playerRepository.playerModifiers(db, playerId), ...playerRepository.mealModifiersFor(db, playerId, "foraging")];
    const setup: ForagingSetup = {
        axe: axe.stats,
        fortune: applyModifiers(0, modifiers, FORAGING_FORTUNE_STAT),
        fatigue: Math.round(applyModifiers(0, modifiers, FORAGING_FATIGUE_STAT)),
    };

    const saved = savedTree(db, playerId, placeId, now);
    let run: ForagingState;
    try {
        run = saved.progress
            ? resumeForagingState(saved.tree, saved.progress, hand, setup, randomSeed())
            : newForagingState(saved.tree, hand, setup, randomSeed());
    } catch (error) {
        if (error instanceof ForagingRuleError) throw AppError.badRequest(error.message);
        throw error;
    }
    if (!canPlayAny(run)) throw AppError.badRequest("Nothing in your hand can be played on this tree now");

    const stored: StoredRun = { placeId, axe: { itemId: axe.itemId, name: axe.name }, run };
    const id = crypto.randomUUID();
    db.run(INSERT_RUN, id, playerId, "foraging", "[]", null, JSON.stringify(stored), 0, null, null, null, null, null, now);
    // A meal is spent on a fresh tree, the one its extra Fatigue went into; going back to a tree costs nothing.
    if (!saved.progress) playerRepository.spendMealOn(db, playerId, "foraging");
    return view(id, stored);
}

/**
 * One card, or walking away. Saved with the card's charge in one
 * transaction; the step that ends the Run also gives the haul and XP and
 * saves the tree (see `settle`). The axe stays the one the Run started with.
 */
export function actForaging(world: World, playerId: string, runId: string, action: GeoForagingAction, now = Date.now()): GeoForagingRunView {
    const { db } = world;
    const record = db.one<RunRecord>(FIND_RUN, runId, playerId);
    if (!record || record.kind !== "foraging") throw AppError.notFound("Foraging Run not found");
    if (record.status !== "active") throw AppError.badRequest("You've left that tree");
    const stored = parseStored(record);

    let after: ForagingState;
    try {
        after = stepForaging(stored.run, action as ForagingAction);
    } catch (error) {
        if (error instanceof ForagingRuleError) throw AppError.badRequest(error.message);
        throw error;
    }

    for (const card of after.hand) {
        const previous = stored.run.hand.find((entry) => entry.inventoryId === card.inventoryId);
        if (previous && previous.chargesLeft !== card.chargesLeft) playerRepository.setCharges(db, playerId, card.inventoryId, card.chargesLeft);
    }

    const next: StoredRun = { ...stored, run: after };
    if (after.result) {
        settle(db, playerId, next, now);
        db.run(UPDATE_RUN, record.id, JSON.stringify(next), "left", null, null, now);
    } else {
        db.run(UPDATE_RUN_STATE, JSON.stringify(next), now, record.id);
    }
    return view(record.id, next);
}

/**
 * Ends an open foraging Run as a walk-away: left for too long, or walked off
 * to fish or fight. The haul goes into the inventory and the tree keeps the
 * work done on it.
 */
export function endOpenForaging(db: Db, record: Pick<RunRecord, "id" | "player_id" | "kind" | "state">, now = Date.now()) {
    if (record.kind !== "foraging") return;
    const stored = parseStored(record);
    const run = stored.run.result ? stored.run : stepForaging(stored.run, { type: "walkAway" });
    const next: StoredRun = { ...stored, run };
    settle(db, record.player_id, next, now);
    db.run(UPDATE_RUN, record.id, JSON.stringify(next), "left", null, null, now);
}

/** A Run just ended: the haul and XP to the player, and the tree saved (or, felled or spent, a new one in its place). */
function settle(db: Db, playerId: string, stored: StoredRun, now: number) {
    const result = stored.run.result;
    if (!result) throw new Error("settle: the Run hasn't ended");
    if (result.haul.length > 0) playerRepository.grantItems(db, playerId, result.haul);
    // The outcome the app shows says what the XP came to, bonuses included.
    result.xp = playerRepository.addSkillXp(db, playerId, "foraging", result.xp);
    if (result.kind !== "walked") {
        plantTree(db, playerId, stored.placeId, now);
    } else {
        const expiresAt = now + FORAGING.savedTreeHours * HOUR_MS;
        db.run(SAVE_PROGRESS, playerId, stored.placeId, JSON.stringify(stored.run.tree), JSON.stringify(treeProgress(stored.run)), expiresAt);
    }
}
