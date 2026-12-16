import type { Context } from "hono";
import { GEO_SLAYER_QUEST_ID, type GeoStartSlayerRequest } from "@geo/shared";
import { AppError } from "../../../../game/src/http/AppError";
import type { AppEnv } from "../../app";
import { requirePlayerId } from "../../http/auth";
import { jsonBody } from "../../http/body";
import { trackQuest } from "../quests/quests.repository";
import { assertNotInRun } from "../runs/runs.repository";
import { claimSpawn } from "../world/world.repository";
import * as slayerRepository from "./slayer.repository";

type Ctx = Context<AppEnv>;

/** `GET /geo/slayer`. */
export function getSlayer(c: Ctx) {
    const playerId = requirePlayerId(c);
    const { db } = c.var.world;
    return c.json(db.transaction(() => slayerRepository.slayerView(db, playerId)), 200);
}

/** `POST /geo/slayer`: pays for a quest, starts it, and tracks it. Not mid-Run, which might be the last one's boss. */
export async function startSlayer(c: Ctx) {
    const { questId } = (await jsonBody(c)) as Partial<GeoStartSlayerRequest>;
    if (typeof questId !== "string") throw AppError.badRequest("questId is required");
    const playerId = requirePlayerId(c);
    const { db } = c.var.world;
    const body = db.transaction(() => {
        assertNotInRun(db, playerId, "Finish your Run first");
        slayerRepository.startSlayer(db, playerId, questId);
        trackQuest(db, playerId, GEO_SLAYER_QUEST_ID);
        return slayerRepository.slayerView(db, playerId);
    });
    return c.json(body, 201);
}

/** `DELETE /geo/slayer`: gives the quest up, boss and all. The coins stay spent. */
export function abandonSlayer(c: Ctx) {
    const playerId = requirePlayerId(c);
    const { db } = c.var.world;
    const body = db.transaction(() => {
        assertNotInRun(db, playerId, "Finish your Run first");
        const boss = slayerRepository.endSlayer(db, playerId)?.boss;
        if (boss) claimSpawn(db, playerId, boss.spawnId, Date.now());
        return slayerRepository.slayerView(db, playerId);
    });
    return c.json(body, 200);
}
