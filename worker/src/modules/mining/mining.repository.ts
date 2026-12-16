import type { GeoCaveRunView, GeoCaveSurveyResponse, GeoMiningAction } from "@geo/shared";
import { CONTENT, MINING } from "../../../../game/src/content";
import { LAMP_LIGHT_STAT, MINING_FORTUNE_STAT, PACK_CAPACITY_STAT } from "../../../../game/src/engine/engine.types";
import { randomSeed } from "../../../../game/src/engine/rng";
import { applyModifiers } from "../../../../game/src/engine/stats";
import { AppError } from "../../../../game/src/http/AppError";
import { caveReader, chunkKey, isTransport, isUnchanged, recordEdits, regrow, type CaveReader, type ChunkChanges } from "../../../../game/src/mining/cave-chunks";
import { CaveKnowledge, lampLight } from "../../../../game/src/mining/cave-knowledge";
import { abandonCave, CAVE_EXIT, MiningRuleError, newCaveRun, stepMining, type CaveRunSetup, type CaveRunState, type MiningAction, type MiningHandCard, type MiningStep } from "../../../../game/src/mining/cave-run";
import { toCaveRunView, toCaveSurvey } from "../../../../game/src/modules/mining/geo-mining.view";
import { defeatHealth } from "../../../../game/src/modules/player/geo-camp.rules";
import type { World } from "../../app";
import type { Db } from "../../db/db";
import { assertNotInDungeon } from "../dungeon-runs/dungeon-runs.fights";
import { endOpenFishing } from "../fishing/fishing.repository";
import { endOpenForaging } from "../foraging/foraging.repository";
import * as playerRepository from "../player/player.repository";
import { findLiveRun } from "../runs/runs.repository";
import { FIND_RUN, INSERT_RUN, UPDATE_RUN, UPDATE_RUN_STATE } from "../runs/runs.sql.ts";
import type { RunRecord } from "../runs/runs.types";
import { autoSwap } from "../wardrobe/wardrobe.repository";
import { DELETE_CHUNK, FIND_CAVE, FIND_CAVE_CHUNKS, FIND_CAVES, FIND_CHUNK, FIND_KNOWLEDGE, INSERT_CAVE, PUT_CHUNK, PUT_KNOWLEDGE, RAISE_DEEPEST, SET_CHESTS_TAKEN, SET_UNSEEN, CLEAR_UNSEEN } from "./mining.sql.ts";

/**
 * Mining Runs in the player's caves.
 *
 * A player has one cave per cave type (`caves`), made with a random seed on
 * their first Run there. Its rock is rebuilt from the seed chunk by chunk
 * (game/src/mining/cave-chunks.ts); what they change is a `cave_chunks` row
 * per chunk, read the first time a Run touches that chunk, with the deposits
 * due by the Run's start regrown into it (so nothing regrows while it's
 * open); that's saved with the chunk's next write. Built chunks are kept in
 * the World's memory for the Run (`world.caveChunks`). What they
 * know of it (game/src/mining/cave-knowledge.ts) is a `cave_knowledge` row
 * per chunk, kept across Runs: each step's lit and revealed tiles are
 * learned into it, and the app is sent only known tiles.
 *
 * Runs share the `runs` table; their state is a `StoredRun`. A move is one
 * write (the Run), plus the player's health when a fall hurt and each
 * chunk where they learned something. A card play
 * also writes the card's charge, the supply it used up (from the supply pack, which can't be repacked mid-Run), and each chunk its
 * dig or the physics changed, deposits taken with when they regrow (rebuilt
 * into the World's memory as it now reads). Dropping haul writes only the Run. The pickaxe is the one worn as the Run starts (after auto-swap),
 * and stays worn: changing the main hand is refused while a Run is open
 * (player.controller setEquipment). Mining Fortune is fixed as the Run
 * starts too, and so are the pack's capacity and the lamp's light. The supplies are the ones
 * packed at camp (player.controller packSupplies); dying doesn't take them.
 *
 * The only way out is walking out at the entrance, which gives the whole
 * haul and what the finds opened into. Nothing else ends a Run early:
 * starting a fight, fishing, foraging, a dungeon or another cave is
 * refused (`assertNotInCave`). Dying (0 HP, or a Run left alone past
 * `ABANDON_AFTER_MS`, which findLiveRun ends with `endOpenMining`) loses
 * the haul, the finds and the purse, and leaves a defeat's health. The
 * Mining XP is given either way, and the cave's deepest point raised if it
 * went deeper. A Run that died left alone ended with nobody watching, so its
 * cave keeps it (`unseen_run_id`) until the app shows the results: on the
 * next step if the app is still on the cave, else from the survey.
 * Each function runs inside the caller's transaction.
 */

/** A mining Run's `runs.state`: the rules' state; the cave's seed and deepest point when it started; when it started (epoch ms); the purse a death took. */
type StoredRun = { seed: number; deepest: number; startedAt: number; coinsLost?: number; run: CaveRunState };

const parseStored = (record: Pick<RunRecord, "state">) => JSON.parse(record.state) as StoredRun;

/** The player's cave of a type, made the first time. */
function findOrMakeCave(db: Db, playerId: string, caveId: string): { seed: number; deepest: number } {
    const row = db.one<{ seed: number; deepest: number }>(FIND_CAVE, playerId, caveId);
    if (row) return { seed: row.seed, deepest: row.deepest };
    const seed = randomSeed();
    db.run(INSERT_CAVE, playerId, caveId, seed);
    return { seed, deepest: 0 };
}

/** The depths of the chests the player has carried out of a cave. */
function chestsTaken(db: Db, playerId: string, caveId: string): number[] {
    const row = db.one<{ chests_taken: string }>(FIND_CAVE, playerId, caveId);
    return row ? (JSON.parse(row.chests_taken) as number[]) : [];
}

/** What the player changed in one chunk, if anything, with the deposits due by `asOf` regrown. */
function findChanges(db: Db, playerId: string, caveId: string, key: string, asOf: number): ChunkChanges | undefined {
    const row = db.one<{ changes: string }>(FIND_CHUNK, playerId, caveId, key);
    return row ? regrow(JSON.parse(row.changes) as ChunkChanges, asOf).changes : undefined;
}

/** Saves a chunk's changes; a chunk back to just as it generates loses its row. */
export function saveChanges(db: Db, playerId: string, caveId: string, cx: number, cy: number, changes: ChunkChanges) {
    const key = chunkKey(cx, cy);
    if (isUnchanged(changes)) db.run(DELETE_CHUNK, playerId, caveId, key);
    else db.run(PUT_CHUNK, playerId, caveId, key, JSON.stringify(changes));
}

/** The Run's cave as the player has left it, built chunks kept in the World's memory for the Run. */
function readerFor(world: World, playerId: string, runId: string, stored: StoredRun): CaveReader {
    const { caveId } = stored.run;
    return caveReader(CONTENT.caves[caveId]!, stored.seed, (cx, cy) => findChanges(world.db, playerId, caveId, chunkKey(cx, cy), stored.startedAt), world.caveChunks.forRun(runId));
}

/** What the player knows of a cave, read chunk by chunk. */
function knowledgeOf(db: Db, playerId: string, caveId: string): CaveKnowledge {
    return new CaveKnowledge((cx, cy) => db.one<{ seen: string }>(FIND_KNOWLEDGE, playerId, caveId, chunkKey(cx, cy))?.seen);
}

/** Stores every chunk the player learned something in. */
function saveKnowledge(db: Db, playerId: string, caveId: string, knowledge: CaveKnowledge) {
    for (const { cx, cy, seen } of knowledge.changedChunks()) db.run(PUT_KNOWLEDGE, playerId, caveId, chunkKey(cx, cy), seen);
}

const view = (world: World, playerId: string, id: string, stored: StoredRun, knowledge: CaveKnowledge, step?: MiningStep): GeoCaveRunView =>
    toCaveRunView(id, readerFor(world, playerId, id, stored), knowledge, stored.run, stored.deepest, step, stored.coinsLost);

/** Refuses with a word on walking out when the player is in a cave: nothing else gets them out of one. */
export function assertNotInCave(record: Pick<RunRecord, "kind"> | undefined) {
    if (record?.kind === "mining") throw AppError.badRequest("You're in a cave. The only way out is back up to the entrance.");
}

/** The player's mining hand, as the Run plays it: cards with a `mine` block and charges left. */
function loadHand(db: Db, playerId: string): MiningHandCard[] {
    const byId = new Map(playerRepository.findInventory(db, playerId).map((row) => [row.id, row]));
    return playerRepository.findHand(db, playerId, "mining").flatMap((id): MiningHandCard[] => {
        const row = byId.get(id);
        const item = row ? CONTENT.items[row.item_id] : undefined;
        if (!row || item?.kind !== "card" || !CONTENT.miningCards[item.cardId] || (row.charges_left ?? 0) <= 0) return [];
        return [{ inventoryId: row.id, itemId: item.id, cardId: item.cardId, chargesLeft: row.charges_left ?? 0 }];
    });
}

/** The held pickaxe's tier, the hand, the supplies packed at camp, Mining Fortune, the pack's capacity, the lamp's light and the cave's chests already carried out. */
function loadSetup(db: Db, playerId: string, caveId: string): CaveRunSetup {
    const inventory = playerRepository.findInventory(db, playerId);
    const slot = playerRepository.findEquipment(db, playerId).find((row) => row.slot === "mainHand");
    const held = slot ? inventory.find((row) => row.id === slot.inventory_id) : undefined;
    const item = held ? CONTENT.items[held.item_id] : undefined;
    const modifiers = [...playerRepository.playerModifiers(db, playerId), ...playerRepository.mealModifiersFor(db, playerId, "mining")];
    const supplies = Object.fromEntries(playerRepository.findSupplyPack(db, playerId).contents.map((entry) => [entry.itemId, entry.quantity]));
    return {
        pickTier: item?.kind === "equipment" ? (item.pickaxe?.tier ?? null) : null,
        hand: loadHand(db, playerId),
        supplies,
        fortune: applyModifiers(0, modifiers, MINING_FORTUNE_STAT),
        capacity: applyModifiers(MINING.run.pack.capacity, modifiers, PACK_CAPACITY_STAT),
        light: Math.round(applyModifiers(MINING.run.startLight, modifiers, LAMP_LIGHT_STAT)),
        chestsTaken: chestsTaken(db, playerId, caveId),
    };
}

/**
 * The survey report for the mining hotspot GUI: every cave type, and for
 * each cave the player has, its deepest point, the ore they mined that has
 * regrown or is regrowing (none under a rail or lift), and their open Run there. Reads only: a deposit
 * due is counted, and refills when a Run next reads its chunk.
 */
export function surveyCaves(db: Db, playerId: string, now = Date.now()): GeoCaveSurveyResponse {
    const mine = new Map(db.all<{ cave_id: string; deepest: number; unseen_run_id: string | null; chests_taken: string }>(FIND_CAVES, playerId).map((row) => [row.cave_id, row]));
    const live = findLiveRun(db, playerId, now);
    const openCave = live?.kind === "mining" ? parseStored(live).run.caveId : null;
    return {
        caves: Object.values(CONTENT.caves).map((cave) => {
            const row = mine.get(cave.id);
            if (!row) return toCaveSurvey(cave, null);
            let regrown = 0;
            let regrowing = 0;
            let next = Infinity;
            for (const row of db.all<{ changes: string }>(FIND_CAVE_CHUNKS, playerId, cave.id)) {
                const changes = JSON.parse(row.changes) as ChunkChanges;
                for (const [index, regrowsAt] of Object.entries(changes.taken)) {
                    // Under a rail or lift: never regrows, so it's neither.
                    if (isTransport(changes.fixtures[Number(index)])) continue;
                    if (regrowsAt <= now) regrown++;
                    else {
                        regrowing++;
                        next = Math.min(next, regrowsAt);
                    }
                }
            }
            return toCaveSurvey(cave, {
                deepest: row.deepest,
                regrown,
                regrowing,
                nextRegrowAt: Number.isFinite(next) ? new Date(next).toISOString() : null,
                openRunId: openCave === cave.id ? live!.id : null,
                unseenRunId: row.unseen_run_id,
            }, JSON.parse(row.chests_taken) as number[]);
        }),
    };
}

/**
 * Opens a Run in the player's cave of `caveId` (made the first time), or
 * resumes the one open there. A Run open in another cave refuses, and so
 * does a fight; a tree or a fishing spot is left. Auto-swap wears a
 * pickaxe loadout first. The player starts at the entrance with their health
 * as it is, their mining hand and their supplies.
 */
export function startMining(world: World, playerId: string, caveId: string, now = Date.now()): GeoCaveRunView {
    const { db } = world;
    if (!CONTENT.caves[caveId]) throw AppError.notFound("No such cave");
    const active = findLiveRun(db, playerId, now);
    if (active?.kind === "mining") {
        const stored = parseStored(active);
        if (stored.run.caveId === caveId) return view(world, playerId, active.id, stored, knowledgeOf(db, playerId, caveId));
        assertNotInCave(active);
    } else if (active?.kind === "fishing") {
        endOpenFishing(db, active);
    } else if (active?.kind === "foraging") {
        endOpenForaging(db, active, now);
    } else if (active) {
        throw AppError.badRequest("You're in a fight. Finish or flee it first.");
    }
    assertNotInDungeon(db, playerId);

    autoSwap(db, playerId, { activity: "mining" });
    const cave = findOrMakeCave(db, playerId, caveId);
    const stored: StoredRun = { ...cave, startedAt: now, run: newCaveRun(caveId, playerRepository.findHealth(db, playerId), loadSetup(db, playerId, caveId), randomSeed()) };
    const id = crypto.randomUUID();
    db.run(INSERT_RUN, id, playerId, "mining", "[]", null, JSON.stringify(stored), 0, null, null, null, null, null, now);
    playerRepository.spendMealOn(db, playerId, "mining");
    // The lamp lights the entrance.
    const knowledge = knowledgeOf(db, playerId, caveId);
    knowledge.learn(lampLight(readerFor(world, playerId, id, stored), CAVE_EXIT).lit);
    saveKnowledge(db, playerId, caveId, knowledge);
    return view(world, playerId, id, stored, knowledge);
}

/** A move, a card play, a Build or leaving, saved in one transaction with what it cost and changed. */
export function actMining(world: World, playerId: string, runId: string, action: GeoMiningAction, now = Date.now()): GeoCaveRunView {
    const { db } = world;
    // A Run left alone too long ends here too, not just when another Run starts.
    findLiveRun(db, playerId, now);
    const record = db.one<RunRecord>(FIND_RUN, runId, playerId);
    if (!record || record.kind !== "mining") throw AppError.notFound("Mining Run not found");
    const stored = parseStored(record);
    const knowledge = knowledgeOf(db, playerId, stored.run.caveId);
    if (record.status !== "active") {
        // It just ran out with the app still on it: the step isn't taken, and the results are shown now.
        if (!markSeen(db, playerId, record.id, stored.run.caveId)) throw AppError.badRequest("You've left that cave");
        return view(world, playerId, record.id, stored, knowledge);
    }

    let step: MiningStep;
    try {
        step = stepMining(readerFor(world, playerId, record.id, stored), stored.run, action as MiningAction, knowledge);
    } catch (error) {
        if (error instanceof MiningRuleError) throw AppError.badRequest(error.message);
        throw error;
    }

    if (step.state.hp !== stored.run.hp) playerRepository.setHealth(db, playerId, step.state.hp, step.state.maxHp);
    if (step.play) savePlay(world, playerId, record.id, stored, step, now);
    knowledge.learn(step.seen);
    saveKnowledge(db, playerId, stored.run.caveId, knowledge);
    let next: StoredRun = { ...stored, run: step.state };
    if (step.state.result) next = settle(db, playerId, record.id, next, now);
    else db.run(UPDATE_RUN_STATE, JSON.stringify(next), now, record.id);
    return view(world, playerId, record.id, next, knowledge, step);
}

/** A card play's or Build's writes: the card's charge, the supply used up, and the chunks it changed, saved and kept in memory as they now read. */
function savePlay(world: World, playerId: string, runId: string, stored: StoredRun, step: MiningStep, now: number) {
    const { db } = world;
    const { caveId } = stored.run;
    for (const card of step.state.hand) {
        const before = stored.run.hand.find((entry) => entry.inventoryId === card.inventoryId);
        if (before && before.chargesLeft !== card.chargesLeft) playerRepository.setCharges(db, playerId, card.inventoryId, card.chargesLeft);
    }
    if (step.play?.used) playerRepository.useSupply(db, playerId, step.play.used);
    const cache = world.caveChunks.forRun(runId);
    const changesOf = (cx: number, cy: number) => findChanges(db, playerId, caveId, chunkKey(cx, cy), stored.startedAt);
    for (const edited of recordEdits(CONTENT.caves[caveId]!, stored.seed, step.edits, changesOf, now)) {
        saveChanges(db, playerId, caveId, edited.cx, edited.cy, edited.changes);
        cache.set(chunkKey(edited.cx, edited.cy), edited.chunk);
    }
}

/**
 * Ends a mining Run left alone too long: the player didn't make it out.
 * Needs no cave. Nobody saw it happen, so the cave keeps it as unseen until
 * the app shows its results (`markSeen`).
 */
export function endOpenMining(db: Db, record: Pick<RunRecord, "id" | "player_id" | "kind" | "state">, now = Date.now()) {
    if (record.kind !== "mining") return;
    const stored = parseStored(record);
    settle(db, record.player_id, record.id, { ...stored, run: abandonCave(stored.run) }, now);
    db.run(SET_UNSEEN, record.player_id, stored.run.caveId, record.id);
}

/** One of the player's cave Runs as it stands, open or ended, for the results of one that ended unseen. Changes nothing. */
export function findMining(world: World, playerId: string, runId: string, now = Date.now()): GeoCaveRunView {
    const { db } = world;
    findLiveRun(db, playerId, now);
    const record = db.one<RunRecord>(FIND_RUN, runId, playerId);
    if (!record || record.kind !== "mining") throw AppError.notFound("Mining Run not found");
    const stored = parseStored(record);
    return view(world, playerId, record.id, stored, knowledgeOf(db, playerId, stored.run.caveId));
}

/** The app has shown an unseen Run's results; false when it wasn't the unseen one (already shown, or never unseen). */
export function markSeen(db: Db, playerId: string, runId: string, caveId?: string): boolean {
    if (caveId === undefined) {
        const record = db.one<RunRecord>(FIND_RUN, runId, playerId);
        if (!record || record.kind !== "mining") throw AppError.notFound("Mining Run not found");
        caveId = parseStored(record).run.caveId;
    }
    const before = db.one<{ unseen_run_id: string | null }>(FIND_CAVE, playerId, caveId)?.unseen_run_id;
    if (before !== runId) return false;
    db.run(CLEAR_UNSEEN, playerId, caveId, runId);
    return true;
}

/**
 * A Run just ended. Walked out: the haul, opened finds and depth chests to the player, and those chests never again.
 * Died: the purse lost and a defeat's health. Either way the XP, the cave's
 * deepest point raised if this went deeper, and the Run closed. Returns the Run as stored.
 */
function settle(db: Db, playerId: string, runId: string, stored: StoredRun, now: number): StoredRun {
    const result = stored.run.result;
    if (!result) throw new Error("settle: the Run hasn't ended");
    if (result.kind === "walked") {
        const grants = [...result.haul, ...result.opened.flatMap((find) => find.items), ...result.chests.flatMap((chest) => chest.items)].filter((grant) => grant.quantity > 0);
        if (grants.length > 0) playerRepository.grantItems(db, playerId, grants);
        if (result.chests.length > 0) {
            const taken = [...stored.run.chestsTaken, ...result.chests.map((chest) => chest.depth)];
            db.run(SET_CHESTS_TAKEN, playerId, stored.run.caveId, JSON.stringify(taken));
        }
    } else {
        stored = { ...stored, coinsLost: playerRepository.loseAllCoins(db, playerId, "mining-death", runId) };
        const max = playerRepository.playerMaxHealth(db, playerId);
        playerRepository.setHealth(db, playerId, defeatHealth(max), max);
    }
    // The outcome the app shows says what the XP came to, bonuses included.
    const xp = playerRepository.addSkillXp(db, playerId, "mining", result.xp);
    stored = { ...stored, run: { ...stored.run, result: { ...result, xp } } };
    if (stored.run.deepest > stored.deepest) db.run(RAISE_DEEPEST, playerId, stored.run.caveId, stored.run.deepest);
    db.run(UPDATE_RUN, runId, JSON.stringify(stored), result.kind === "walked" ? "left" : "defeat", null, stored.coinsLost ?? null, now);
    return stored;
}
