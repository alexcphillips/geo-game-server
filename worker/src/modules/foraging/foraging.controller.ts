import type { Context } from "hono";
import { GEO_FORAGING_ACTION_TYPES, GEO_FORAGING_PLACE_ID_MAX, type GeoForagingAction } from "@geo/shared";
import { TREE_TARGETS } from "../../../../game/src/content/foraging";
import { AppError } from "../../../../game/src/http/AppError";
import type { AppEnv } from "../../app";
import { requirePlayerId } from "../../http/auth";
import { jsonBody } from "../../http/body";
import * as foragingRepository from "./foraging.repository";

type Ctx = Context<AppEnv>;

const TARGETS: readonly string[] = TREE_TARGETS;

/**
 * The place's id, as the map gives it: a tile place's or a hand-made one's.
 * Trusted as sent, like a fishing spot's tier: the server doesn't have the
 * map tiles (see the backend TODO on location spoofing).
 */
async function placeIdOf(c: Ctx): Promise<string> {
    const { placeId } = await jsonBody(c);
    if (typeof placeId !== "string" || !placeId || placeId.length > GEO_FORAGING_PLACE_ID_MAX) {
        throw AppError.badRequest(`placeId must be 1–${GEO_FORAGING_PLACE_ID_MAX} characters`);
    }
    return placeId;
}

/** The tree at a place, for the pre-Run menu. A POST: looking at a place for the first time rolls its tree. */
export async function lookAtTree(c: Ctx) {
    const placeId = await placeIdOf(c);
    const playerId = requirePlayerId(c);
    const { db } = c.var.world;
    return c.json(db.transaction(() => foragingRepository.lookAtTree(db, playerId, placeId)), 200);
}

export async function startForaging(c: Ctx) {
    const placeId = await placeIdOf(c);
    const playerId = requirePlayerId(c);
    const { world } = c.var;
    return c.json(world.db.transaction(() => foragingRepository.startForaging(world, playerId, placeId)), 201);
}

export async function act(c: Ctx) {
    const body = await jsonBody(c);
    if (!(GEO_FORAGING_ACTION_TYPES as readonly unknown[]).includes(body.type)) throw AppError.badRequest("type must be a foraging action");
    let action: GeoForagingAction;
    if (body.type === "play") {
        if (typeof body.inventoryId !== "string") throw AppError.badRequest("Missing inventoryId");
        if (body.target !== undefined && !TARGETS.includes(body.target as string)) throw AppError.badRequest("target must be something on the tree");
        action = { type: "play", inventoryId: body.inventoryId, ...(body.target !== undefined && { target: body.target as string }) };
    } else {
        action = { type: "walkAway" };
    }
    const playerId = requirePlayerId(c);
    const runId = c.req.param("runId") ?? "";
    const { world } = c.var;
    return c.json(world.db.transaction(() => foragingRepository.actForaging(world, playerId, runId, action)), 200);
}
