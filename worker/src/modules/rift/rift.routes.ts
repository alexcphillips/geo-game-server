import { Hono } from "hono";
import { GEO_API_PATHS } from "@geo/shared";
import type { AppEnv } from "../../app";
import { auth } from "../../http/auth";
import * as riftController from "./rift.controller";

/** The daily rift: today's walking toward it, and opening its spot. */
export const riftRoutes = new Hono<AppEnv>();

riftRoutes.get(GEO_API_PATHS.rift.today, auth, riftController.today);
riftRoutes.post(GEO_API_PATHS.rift.today, auth, riftController.open);
