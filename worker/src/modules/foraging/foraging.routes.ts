import { Hono } from "hono";
import { GEO_API_PATHS } from "@geo/shared";
import type { AppEnv } from "../../app";
import { auth } from "../../http/auth";
import * as foragingController from "./foraging.controller";

/** Foraging Runs: look at a place's tree, work it card by card, walk away or fell it. */
export const foragingRoutes = new Hono<AppEnv>();

foragingRoutes.post(GEO_API_PATHS.foraging.tree, auth, foragingController.lookAtTree);
foragingRoutes.post(GEO_API_PATHS.foraging.start, auth, foragingController.startForaging);
foragingRoutes.post(GEO_API_PATHS.foraging.actions, auth, foragingController.act);
