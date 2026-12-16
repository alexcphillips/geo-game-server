import { GEO_SLAYER_BOSS_MINUTES, GEO_SLAYER_UNLOCK_TIER, type GeoQuestView, type GeoSlayerResponse } from "@geo/shared";
import type { SlayerTierDef } from "../../../../game/src/content/content.types";
import { AppError } from "../../../../game/src/http/AppError";
import {
    killsAfter,
    slayerQuestLogView,
    slayerQuestViews,
    slayerStage,
    slayerTiers,
    type SlayerState,
} from "../../../../game/src/modules/slayer/geo-slayer.rules";
import type { Db } from "../../db/db";
import { addSkillXp, findSkillLevels, spendCoins } from "../player/player.repository";
import { findOpenTier } from "../quests/quests.repository";
import { DELETE_SLAYER, FIND_SLAYER, INSERT_SLAYER, SET_BOSS, SET_KILLS, SET_SLAYER_TRACKED } from "./slayer.sql.ts";

/**
 * The player's Slayer quest: at most one row each. The boss is an ordinary
 * spawn row (modules/world places it and keeps it by the player);
 * `boss_spawn_id` is how a fight with it is told from any other.
 */

type SlayerRow = {
    quest_id: string;
    kills: number;
    tracked: number;
    started_at: number;
    boss_spawn_id: string | null;
    boss_leaves_at: number | null;
};

const TIERS = slayerTiers();

type Held = { state: SlayerState; tier: SlayerTierDef & { title: string } };

/** The quest the player is on; undefined for none, or one gone from the content. */
function findHeld(db: Db, playerId: string): Held | undefined {
    const row = db.one<SlayerRow>(FIND_SLAYER, playerId);
    const tier = row && TIERS.get(row.quest_id);
    if (!row || !tier) return undefined;
    const state: SlayerState = {
        questId: row.quest_id,
        kills: row.kills,
        startedAt: row.started_at,
        tracked: row.tracked === 1,
        boss: row.boss_spawn_id !== null && row.boss_leaves_at !== null ? { spawnId: row.boss_spawn_id, leavesAt: row.boss_leaves_at } : null,
    };
    return { state, tier };
}

const isUnlocked = (db: Db, playerId: string) => findOpenTier(db, playerId) >= GEO_SLAYER_UNLOCK_TIER;

export function slayerView(db: Db, playerId: string, now = Date.now()): GeoSlayerResponse {
    const held = findHeld(db, playerId);
    return {
        unlocked: isUnlocked(db, playerId),
        quests: slayerQuestViews(),
        active: held
            ? {
                  questId: held.state.questId,
                  kills: held.state.kills,
                  stage: slayerStage(held.state, held.tier, now),
                  bossLeavesAt: held.state.boss ? new Date(held.state.boss.leavesAt).toISOString() : null,
              }
            : null,
    };
}

/** Pays for a quest and starts it. Refuses while another is going. */
export function startSlayer(db: Db, playerId: string, questId: string, now = Date.now()) {
    const tier = TIERS.get(questId);
    if (!tier) throw AppError.badRequest("Unknown Slayer quest");
    if (!isUnlocked(db, playerId)) throw AppError.badRequest(`Slayer opens with tier ${GEO_SLAYER_UNLOCK_TIER} enemies`);
    const held = findHeld(db, playerId);
    if (held && slayerStage(held.state, held.tier, now) !== "escaped") throw AppError.badRequest("You're already on a Slayer quest");
    if ((findSkillLevels(db, playerId).slayer ?? 1) < tier.level) throw AppError.badRequest(`You need Slayer ${tier.level}`);
    spendCoins(db, playerId, tier.cost, "slayer-start", `slayer:${questId}`);
    db.run(INSERT_SLAYER, playerId, questId, now);
}

/** Ends the quest, however it went. Returns it as it was. */
export function endSlayer(db: Db, playerId: string): SlayerState | undefined {
    const held = findHeld(db, playerId);
    db.run(DELETE_SLAYER, playerId);
    return held?.state;
}

/** The quest for the quest log, or null. */
export function slayerQuest(db: Db, playerId: string, now = Date.now()): GeoQuestView | null {
    const held = findHeld(db, playerId);
    return held ? slayerQuestLogView(held.state, held.tier, now) : null;
}

export function setSlayerTracked(db: Db, playerId: string, tracked: boolean) {
    db.run(SET_SLAYER_TRACKED, tracked ? 1 : 0, playerId);
}

/** Enemies still being hunted, for spawns to pull toward. */
export function findSlayerTargets(db: Db, playerId: string): string[] {
    const held = findHeld(db, playerId);
    return held && held.state.kills < held.tier.kills ? held.tier.targets : [];
}

/**
 * The boss that should be on the player's map now, with the id its spawn row
 * has (or is to have). The first look after the last kill starts its clock.
 */
export function bossOnMap(db: Db, playerId: string, now: number): { spawnId: string; enemyId: string; leavesAt: number } | null {
    const held = findHeld(db, playerId);
    if (!held) return null;
    const { state, tier } = held;
    const stage = slayerStage(state, tier, now);
    if (stage === "hunting" || stage === "escaped") return null;
    let { boss } = state;
    if (!boss) {
        boss = { spawnId: crypto.randomUUID(), leavesAt: now + GEO_SLAYER_BOSS_MINUTES * 60_000 };
        db.run(SET_BOSS, boss.spawnId, boss.leavesAt, playerId);
    }
    return { spawnId: boss.spawnId, enemyId: tier.boss, leavesAt: boss.leavesAt };
}

/** Whether this spawn is the player's Slayer boss. */
export function isSlayerBoss(db: Db, playerId: string, spawnId: string | null): boolean {
    return spawnId !== null && findHeld(db, playerId)?.state.boss?.spawnId === spawnId;
}

/**
 * A won fight, in its own transaction: counts its kills, or if it was the
 * boss, pays Slayer XP and ends the quest. A boss fight begun in time counts
 * however long it took. `summoned`: the name of the boss these kills brought.
 */
export function recordSlayerWin(db: Db, playerId: string, enemyIds: string[], spawnId: string | null): { xp: number; summoned: string | null } {
    const held = findHeld(db, playerId);
    if (!held) return { xp: 0, summoned: null };
    const { state, tier } = held;
    if (spawnId !== null && state.boss?.spawnId === spawnId) {
        db.run(DELETE_SLAYER, playerId);
        return { xp: addSkillXp(db, playerId, "slayer", tier.xp), summoned: null };
    }
    const kills = killsAfter(state, tier, enemyIds);
    if (kills === state.kills) return { xp: 0, summoned: null };
    db.run(SET_KILLS, kills, playerId);
    return { xp: 0, summoned: kills >= tier.kills ? (slayerQuestViews().find((quest) => quest.id === state.questId)?.boss.name ?? null) : null };
}
