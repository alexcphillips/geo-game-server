import type { Context } from "hono";
import { GEO_RIFT_SKILLS, isValidPoint, type GeoOpenRiftRequest, type GeoRiftSkill } from "@geo/shared";
import { AppError } from "../../../../game/src/http/AppError";
import type { AppEnv } from "../../app";
import { requirePlayerId } from "../../http/auth";
import { jsonBody } from "../../http/body";
import * as riftRepository from "./rift.repository";

type Ctx = Context<AppEnv>;

export function today(c: Ctx) {
    const playerId = requirePlayerId(c);
    return c.json(riftRepository.riftToday(c.var.world, playerId, Date.now()), 200);
}

/** Opens today's rift spot where the player stands; the repository checks that against where the World last saw them. */
export async function open(c: Ctx) {
    const { skill, latitude, longitude } = (await jsonBody(c)) as Partial<GeoOpenRiftRequest>;
    if (!GEO_RIFT_SKILLS.includes(skill as GeoRiftSkill)) throw AppError.badRequest(`skill must be one of ${GEO_RIFT_SKILLS.join(", ")}`);
    const here = { latitude: Number(latitude), longitude: Number(longitude) };
    if (!isValidPoint(here)) throw AppError.badRequest("latitude and longitude are required");
    const playerId = requirePlayerId(c);
    const { world } = c.var;
    return c.json(world.db.transaction(() => riftRepository.openRift(world, playerId, skill as GeoRiftSkill, here, Date.now())), 201);
}
