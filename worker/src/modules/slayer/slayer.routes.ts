import { Hono } from "hono";
import { GEO_API_PATHS } from "@geo/shared";
import type { AppEnv } from "../../app";
import { auth } from "../../http/auth";
import * as slayerController from "./slayer.controller";

/** Slayer quests: what can be started, starting one, and giving it up. */
export const slayerRoutes = new Hono<AppEnv>();

slayerRoutes.get(GEO_API_PATHS.slayer, auth, slayerController.getSlayer);
slayerRoutes.post(GEO_API_PATHS.slayer, auth, slayerController.startSlayer);
slayerRoutes.delete(GEO_API_PATHS.slayer, auth, slayerController.abandonSlayer);
