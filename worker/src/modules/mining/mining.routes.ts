import { Hono } from "hono";
import { GEO_API_PATHS } from "@geo/shared";
import type { AppEnv } from "../../app";
import { auth } from "../../http/auth";
import * as miningController from "./mining.controller";

/** Mining Runs: into the player's cave, tile by tile, and back out. */
export const miningRoutes = new Hono<AppEnv>();

miningRoutes.get(GEO_API_PATHS.mining.caves, auth, miningController.survey);
miningRoutes.post(GEO_API_PATHS.mining.start, auth, miningController.startMining);
miningRoutes.get(GEO_API_PATHS.mining.run, auth, miningController.findRun);
miningRoutes.post(GEO_API_PATHS.mining.actions, auth, miningController.act);
miningRoutes.post(GEO_API_PATHS.mining.seen, auth, miningController.seen);
