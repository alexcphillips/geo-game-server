import { describe, expect, it } from "vitest";
import { GEO_API_PATHS, type GeoRiftResponse } from "@geo/shared";
import { RIFT } from "../../game/src/content";
import { call, inWorld, newPlayer, rowsWrittenBy } from "./helpers";

/** The daily rift: walking toward it, then opening its spot where the player stands. */

const START = { latitude: 51.5007, longitude: -0.1246 };
/** Metres per degree of latitude, near enough. */
const METRES_PER_DEGREE = 111_195;
const worldAt = (point: { latitude: number; longitude: number }) =>
    `${GEO_API_PATHS.world}?latitude=${point.latitude}&longitude=${point.longitude}`;

/**
 * Walks `metres` north in 50 m legs, each a jog's worth of time apart (the
 * anchor's clock is moved back, so no real waiting). Returns where it ends.
 */
async function walk(token: string, playerId: string, from: { latitude: number; longitude: number }, metres: number) {
    let here = from;
    await call("GET", worldAt(here), token);
    for (let done = 0; done < metres; done += 50) {
        await inWorld((_db, world) => {
            const travel = world.state.travel.get(playerId)?.travel;
            if (travel) travel.at -= 30_000;
        });
        here = { latitude: here.latitude + 50 / METRES_PER_DEGREE, longitude: here.longitude };
        await call("GET", worldAt(here), token);
    }
    return here;
}

const today = async (token: string) => (await call<GeoRiftResponse>("GET", GEO_API_PATHS.rift.today, token)).body;

describe("rift", () => {
    it("starts the day at no walking and no spot", async () => {
        const { token } = await newPlayer("rift-new");
        const rift = await today(token);
        expect(rift).toMatchObject({ walkedMetres: 0, goalMetres: RIFT.walkMetres, usedToday: false, spot: null });
    });

    it("refuses to open before the walk, then opens once where the player stands", async () => {
        const { token, id } = await newPlayer("rift-walker");
        expect((await call("POST", GEO_API_PATHS.rift.today, token, { skill: "mining", ...START })).status).toBe(400);

        const here = await walk(token, id, START, RIFT.walkMetres + 50);
        expect((await today(token)).walkedMetres).toBe(RIFT.walkMetres);

        const far = { latitude: here.latitude + 0.01, longitude: here.longitude };
        expect((await call("POST", GEO_API_PATHS.rift.today, token, { skill: "fishing", ...far })).status, "not across town").toBe(400);
        expect((await call("POST", GEO_API_PATHS.rift.today, token, { skill: "dungeon", ...here })).status).toBe(400);

        const opened = await call<GeoRiftResponse>("POST", GEO_API_PATHS.rift.today, token, { skill: "fishing", ...here });
        expect(opened.status).toBe(201);
        expect(opened.body.usedToday).toBe(true);
        expect(opened.body.spot).toMatchObject({ skill: "fishing", latitude: here.latitude, longitude: here.longitude });
        expect(Date.parse(opened.body.spot!.closesAt) - Date.now()).toBeGreaterThan((RIFT.openHours - 0.1) * 3_600_000);

        expect((await call("POST", GEO_API_PATHS.rift.today, token, { skill: "mining", ...here })).status, "one a day").toBe(400);
        expect((await today(token)).spot?.id).toBe(opened.body.spot!.id);
    });

    it("writes walking in steps, not every poll", async () => {
        const { token, id } = await newPlayer("rift-budget");
        const writes = await rowsWrittenBy(() => walk(token, id, START, 300));
        // A spawn row per 75 m banked can come too; the rift adds a row per 100 m, never one per poll.
        const legs = 300 / 50;
        expect(writes).toBeLessThan(legs + 3 + 300 / 75 + 1);
        const saved = await inWorld((db) => db.one<{ walked_metres: number }>(`SELECT walked_metres FROM rifts WHERE player_id = ?;`, id));
        expect(saved?.walked_metres).toBeGreaterThanOrEqual(200);
    });
});
