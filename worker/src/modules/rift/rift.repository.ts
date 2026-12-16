import { distanceMetres, type GeoPoint, type GeoRiftResponse, type GeoRiftSkill, type GeoRiftSpot } from "@geo/shared";
import { RIFT } from "../../../../game/src/content";
import { AppError } from "../../../../game/src/http/AppError";
import type { Db } from "../../db/db";
import type { World } from "../../app";
import { FIND_RIFT, OPEN_RIFT, SAVE_WALK } from "./rift.sql.ts";

/**
 * The daily rift. Walking is counted from the World's travel memory (the
 * spawns poll) and written only every `FLUSH_METRES` and on reaching the
 * goal, to keep writes low; a restart can lose that last stretch.
 */

/** Unsaved walking is written once it reaches this. */
const FLUSH_METRES = 100;
/**
 * The World must have seen the player this recently to open a rift where they
 * say they are. Standing still, the travel anchor's time moves only every
 * `maxLegSeconds` (5 minutes), so this allows for that and a slow poll.
 */
const SEEN_WITHIN_MS = 10 * 60_000;
const DAY_MS = 86_400_000;

type RiftRow = {
    walk_day: string;
    walked_metres: number;
    opened_day: string | null;
    skill: GeoRiftSkill | null;
    latitude: number | null;
    longitude: number | null;
    closes_at: number | null;
};

/** Today's walking as the World holds it: what's saved, and what isn't yet. */
export type RiftWalk = { day: string; saved: number; pending: number };

const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

function walkToday(db: Db, playerId: string, memory: RiftWalk | undefined, now: number): RiftWalk {
    const day = utcDay(now);
    if (memory?.day === day) return memory;
    const row = db.one<RiftRow>(FIND_RIFT, playerId);
    return { day, saved: row?.walk_day === day ? row.walked_metres : 0, pending: 0 };
}

/**
 * Adds a counted leg (`legMetres` in world/travel.ts) to today's walking.
 * Returns the new memory, for the caller to keep once its transaction commits.
 */
export function countWalk(db: Db, playerId: string, memory: RiftWalk | undefined, metres: number, now: number): RiftWalk {
    const walk = walkToday(db, playerId, memory, now);
    if (metres <= 0 || walk.saved >= RIFT.walkMetres) return walk;
    const total = Math.min(RIFT.walkMetres, walk.saved + walk.pending + metres);
    if (total - walk.saved < FLUSH_METRES && total < RIFT.walkMetres) return { ...walk, pending: total - walk.saved };
    db.run(SAVE_WALK, playerId, walk.day, total);
    return { day: walk.day, saved: total, pending: 0 };
}

function spotOf(playerId: string, row: RiftRow | undefined, now: number): GeoRiftSpot | null {
    if (!row?.opened_day || !row.skill || row.latitude === null || row.longitude === null || row.closes_at === null) return null;
    if (row.closes_at <= now) return null;
    return {
        // Per player and day: foraging keeps the player's tree by it, and fishing rolls activity from it.
        id: `rift-${playerId.slice(0, 8)}-${row.opened_day}`,
        skill: row.skill,
        latitude: row.latitude,
        longitude: row.longitude,
        closesAt: new Date(row.closes_at).toISOString(),
    };
}

export function riftToday(world: World, playerId: string, now: number): GeoRiftResponse {
    const memory = world.travel.get(playerId);
    const walk = walkToday(world.db, playerId, memory?.riftWalk, now);
    if (memory) memory.riftWalk = walk;
    const row = world.db.one<RiftRow>(FIND_RIFT, playerId);
    const day = utcDay(now);
    return {
        walkedMetres: Math.min(RIFT.walkMetres, walk.saved + walk.pending),
        goalMetres: RIFT.walkMetres,
        usedToday: row?.opened_day === day,
        nextDayAt: new Date((Math.floor(now / DAY_MS) + 1) * DAY_MS).toISOString(),
        spot: spotOf(playerId, row, now),
        openHours: RIFT.openHours,
    };
}

/**
 * Opens today's spot of `skill` at `here`: once a day, after the day's walk,
 * and only near where the World last saw the player.
 */
export function openRift(world: World, playerId: string, skill: GeoRiftSkill, here: GeoPoint, now: number): GeoRiftResponse {
    const { db } = world;
    const today = riftToday(world, playerId, now);
    if (today.usedToday) throw AppError.badRequest("Today's rift is spent. A new one comes at midnight UTC.");
    if (today.walkedMetres < today.goalMetres) throw AppError.badRequest(`Walk ${Math.ceil(today.goalMetres - today.walkedMetres)} m more to open the rift.`);
    const seen = world.travel.get(playerId)?.travel;
    if (!seen || now - seen.at > SEEN_WITHIN_MS) throw AppError.badRequest("Still finding you. Give the map a moment, then try again.");
    if (distanceMetres(seen, here) > RIFT.nearMetres) throw AppError.badRequest("A rift opens only where you're standing.");
    db.run(OPEN_RIFT, playerId, utcDay(now), skill, here.latitude, here.longitude, now + RIFT.openHours * 3_600_000);
    return riftToday(world, playerId, now);
}
