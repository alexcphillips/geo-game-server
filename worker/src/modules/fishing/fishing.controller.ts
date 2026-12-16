import type { Context } from "hono";
import { GEO_FISHING_ACTION_TYPES, type GeoFishingAction } from "@geo/shared";
import { AppError } from "../../../../game/src/http/AppError";
import type { AppEnv } from "../../app";
import { requirePlayerId } from "../../http/auth";
import { jsonBody } from "../../http/body";
import * as fishingRepository from "./fishing.repository";

type Ctx = Context<AppEnv>;

/**
 * Opens a fishing Run at a spot, by its place id. The id is the app's word:
 * fishing water comes from the map tiles, which the server doesn't have (see
 * the backend TODO on location spoofing). It only sets the spot's activity.
 */
export async function startFishing(c: Ctx) {
    const { placeId, utcOffsetMinutes } = await jsonBody(c);
    if (typeof placeId !== "string" || !placeId || placeId.length > 128) throw AppError.badRequest("placeId must be 1–128 characters");
    // The phone's own clock: unverifiable, like its location, and that's accepted.
    const offset = utcOffsetMinutes === undefined ? 0 : Number(utcOffsetMinutes);
    if (!Number.isInteger(offset) || Math.abs(offset) > 14 * 60) throw AppError.badRequest("utcOffsetMinutes must be whole minutes within ±14 hours");
    const playerId = requirePlayerId(c);
    const { world } = c.var;
    return c.json(world.db.transaction(() => fishingRepository.startFishing(world, playerId, placeId, offset)), 201);
}

export async function act(c: Ctx) {
    const body = await jsonBody(c);
    if (!(GEO_FISHING_ACTION_TYPES as readonly unknown[]).includes(body.type)) throw AppError.badRequest("type must be a fishing action");
    let action: GeoFishingAction;
    if (body.type === "play") {
        if (typeof body.inventoryId !== "string") throw AppError.badRequest("Missing inventoryId");
        action = { type: "play", inventoryId: body.inventoryId };
    } else {
        action = { type: body.type as Exclude<GeoFishingAction["type"], "play"> };
    }
    const playerId = requirePlayerId(c);
    const runId = c.req.param("runId") ?? "";
    const { world } = c.var;
    return c.json(world.db.transaction(() => fishingRepository.actFishing(world, playerId, runId, action)), 200);
}

export function leave(c: Ctx) {
    const playerId = requirePlayerId(c);
    const runId = c.req.param("runId") ?? "";
    const { world } = c.var;
    world.db.transaction(() => fishingRepository.leaveFishing(world, playerId, runId));
    return c.body(null, 204);
}
