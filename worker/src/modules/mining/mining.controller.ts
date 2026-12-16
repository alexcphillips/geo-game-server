import type { Context } from "hono";
import { GEO_MINING_ACTION_TYPES, GEO_MINING_COORD_MAX, type GeoMiningAction } from "@geo/shared";
import { AppError } from "../../../../game/src/http/AppError";
import type { AppEnv } from "../../app";
import { requirePlayerId } from "../../http/auth";
import { jsonBody } from "../../http/body";
import * as miningRepository from "./mining.repository";

type Ctx = Context<AppEnv>;

const isCoord = (value: unknown): value is number => Number.isInteger(value) && Math.abs(value as number) <= GEO_MINING_COORD_MAX;

const isId = (value: unknown): value is string => typeof value === "string" && value.length > 0 && value.length <= 64;

/** The survey report for every cave type, for the mining hotspot GUI. A dead Run left too long is ended first, as anywhere. */
export function survey(c: Ctx) {
    const playerId = requirePlayerId(c);
    const { db } = c.var.world;
    return c.json(db.transaction(() => miningRepository.surveyCaves(db, playerId)), 200);
}

/**
 * Open a Run in the player's cave of a type, or resume the open one. Any
 * mining hotspot leads to every cave type: the app checks the player is at
 * one, trusted as sent like a fishing spot's tier (the server has no map).
 */
export async function startMining(c: Ctx) {
    const { caveId } = await jsonBody(c);
    if (typeof caveId !== "string" || !caveId || caveId.length > 64) throw AppError.badRequest("caveId must be 1–64 characters");
    const playerId = requirePlayerId(c);
    const { world } = c.var;
    return c.json(world.db.transaction(() => miningRepository.startMining(world, playerId, caveId)), 201);
}

/** One of the player's cave Runs as it stands: the results of one that ended unseen. */
export function findRun(c: Ctx) {
    const playerId = requirePlayerId(c);
    const runId = c.req.param("runId") ?? "";
    const { world } = c.var;
    return c.json(world.db.transaction(() => miningRepository.findMining(world, playerId, runId)), 200);
}

/** The app has shown an unseen Run's results. Idempotent: already shown is fine. */
export function seen(c: Ctx) {
    const playerId = requirePlayerId(c);
    const runId = c.req.param("runId") ?? "";
    const { db } = c.var.world;
    db.transaction(() => miningRepository.markSeen(db, playerId, runId));
    return c.body(null, 204);
}

export async function act(c: Ctx) {
    const body = await jsonBody(c);
    if (!(GEO_MINING_ACTION_TYPES as readonly unknown[]).includes(body.type)) throw AppError.badRequest("type must be a mining action");
    let action: GeoMiningAction;
    if (body.type === "move") {
        if (!isCoord(body.x) || !isCoord(body.y)) throw AppError.badRequest(`x and y must be whole numbers within ±${GEO_MINING_COORD_MAX}`);
        action = { type: "move", x: body.x, y: body.y };
    } else if (body.type === "play") {
        if (!isId(body.inventoryId)) throw AppError.badRequest("inventoryId must be 1–64 characters");
        if (body.supplyId !== undefined && !isId(body.supplyId)) throw AppError.badRequest("supplyId must be 1–64 characters");
        const target = body.target as { x?: unknown; y?: unknown } | undefined;
        if (target !== undefined && (typeof target !== "object" || target === null || !isCoord(target.x) || !isCoord(target.y))) {
            throw AppError.badRequest(`target must be { x, y }, whole numbers within ±${GEO_MINING_COORD_MAX}`);
        }
        action = {
            type: "play",
            inventoryId: body.inventoryId,
            ...(target && { target: { x: target.x as number, y: target.y as number } }),
            ...(body.supplyId !== undefined && { supplyId: body.supplyId }),
        };
    } else if (body.type === "build") {
        if (!isId(body.supplyId)) throw AppError.badRequest("supplyId must be 1–64 characters");
        const target = body.target as { x?: unknown; y?: unknown } | undefined;
        if (typeof target !== "object" || target === null || !isCoord(target.x) || !isCoord(target.y)) {
            throw AppError.badRequest(`target must be { x, y }, whole numbers within ±${GEO_MINING_COORD_MAX}`);
        }
        action = { type: "build", supplyId: body.supplyId, target: { x: target.x as number, y: target.y as number } };
    } else if (body.type === "drop") {
        if (!isId(body.itemId)) throw AppError.badRequest("itemId must be 1–64 characters");
        if (!Number.isInteger(body.quantity) || (body.quantity as number) < 1 || (body.quantity as number) > 1_000_000) throw AppError.badRequest("quantity must be a whole number from 1");
        action = { type: "drop", itemId: body.itemId, quantity: body.quantity as number };
    } else if (body.type === "give-up") {
        action = { type: "give-up" };
    } else {
        action = { type: "leave" };
    }
    const playerId = requirePlayerId(c);
    const runId = c.req.param("runId") ?? "";
    const { world } = c.var;
    return c.json(world.db.transaction(() => miningRepository.actMining(world, playerId, runId, action)), 200);
}
