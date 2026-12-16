import { describe, expect, it } from "vitest";
import { GEO_API_PATHS, type GeoForagingAction, type GeoForagingRunView, type GeoForagingTreeView, type GeoRunResponse } from "@geo/shared";
import { CONTENT } from "../../game/src/content";
import { untouchedTree, type RolledTree } from "../../game/src/foraging/foraging-run";
import { amountOf, call, inWorld, newPlayer, path, rowsWrittenBy } from "./helpers";

/** Foraging end to end in workerd: the saved tree, a Run on it, walking away and coming back, the fall. */

const foraging = GEO_API_PATHS.foraging;
const lookAt = (token: string, placeId: string) => call<GeoForagingTreeView>("POST", foraging.tree, token, { placeId });
const start = (token: string, placeId: string) => call<GeoForagingRunView>("POST", foraging.start, token, { placeId });
const act = (token: string, run: GeoForagingRunView, action: GeoForagingAction) =>
    call<GeoForagingRunView>("POST", path(foraging.actions, { runId: run.id }), token, action);
const playCard = (token: string, run: GeoForagingRunView, cardId: string) =>
    act(token, run, { type: "play", inventoryId: run.hand.find((card) => card.cardId === cardId)!.inventoryId });

const savedRow = (playerId: string, placeId: string) =>
    inWorld((db) => db.one<{ tree: string; progress: string | null; expires_at: number }>(`SELECT tree, progress, expires_at FROM foraging_trees WHERE player_id = ? AND place_id = ?;`, playerId, placeId));

describe("foraging", () => {
    it("rolls a place's tree once and keeps it: looking again rerolls nothing and writes nothing", async () => {
        const { token } = await newPlayer("looker");
        expect((await call("POST", foraging.tree, token, {})).status).toBe(400);
        expect((await lookAt(token, "x".repeat(201))).status).toBe(400);

        const first = await lookAt(token, "tile:park-1");
        expect(first.status, JSON.stringify(first.body)).toBe(200);
        expect(CONTENT.trees[first.body.tree.speciesId]).toBeTruthy();
        expect(first.body.progress).toBeNull();
        expect(first.body.runId).toBeNull();
        expect(first.body.tree.integrity).toBe(first.body.tree.maxIntegrity);
        expect(Date.parse(first.body.expiresAt) - Date.now()).toBeGreaterThan(23 * 3_600_000);

        let again: GeoForagingTreeView | undefined;
        expect(await rowsWrittenBy(async () => (again = (await lookAt(token, "tile:park-1")).body))).toBe(0);
        expect(again).toEqual(first.body);
    });

    it("plays the starter hand with the Felling Axe worn by auto-swap, a turn within its write budget", async () => {
        const { token, me } = await newPlayer("forager");
        const opened = await start(token, "tile:park-2");
        expect(opened.status, JSON.stringify(opened.body)).toBe(201);
        let run = opened.body;
        expect(run.axe.name).toBe("Felling Axe");
        expect(run.hand.map((card) => card.cardId)).toContain("forage.hack");
        expect((await start(token, "tile:park-2")).body.id).toBe(run.id);
        expect((await lookAt(token, "tile:park-2")).body.runId).toBe(run.id);
        expect((await call("PUT", path(GEO_API_PATHS.me.hand, { skill: "foraging" }), token, { inventoryIds: [] })).status).toBe(400);

        const hack = run.hand.find((card) => card.cardId === "forage.hack")!;
        const written = await rowsWrittenBy(async () => (run = (await playCard(token, run, "forage.hack")).body));
        expect(run.turn).toBe(1);
        expect(run.tree.integrity).toBeLessThan(run.tree.maxIntegrity);
        expect(written).toBeLessThanOrEqual(2);
        const after = await me();
        expect(after.inventory.find((row) => row.id === hack.inventoryId)?.chargesLeft).toBe(hack.chargesLeft - 1);

        // The axe is locked: the main hand can't change (so it can't be sold) mid-Run.
        const axeId = after.equipment.mainHand!;
        expect((await call("PUT", path(GEO_API_PATHS.me.equipmentSlot, { slot: "mainHand" }), token, { inventoryId: null })).status).toBe(400);
        expect((await me()).equipment.mainHand).toBe(axeId);

        expect((await act(token, run, { type: "play", inventoryId: "not-a-card" })).status).toBe(400);
        expect((await act(token, run, { type: "play", inventoryId: hack.inventoryId, target: "dragon" })).status).toBe(400);
    });

    it("shows what's on the tree and its clock, finds more with each chop, and takes a card's aim", async () => {
        const { token, id } = await newPlayer("watcher");
        const placeId = "tile:alive";
        await lookAt(token, placeId);
        const tree: RolledTree = { speciesId: "oak", traits: ["fungus-covered", "rotten"], growths: ["bracket-fungus", "heart-rot"] };
        await inWorld((db) => db.run(`UPDATE foraging_trees SET tree = ? WHERE player_id = ? AND place_id = ?;`, JSON.stringify(tree), id, placeId));
        const seen = (await lookAt(token, placeId)).body.tree;
        expect(seen.growths.map((growth) => growth.id)).toEqual(["bracket-fungus", "heart-rot"]);
        expect(seen.likely).toContain("Squirrel");

        let run = (await start(token, placeId)).body;
        run = (await playCard(token, run, "forage.hack")).body;
        expect(run.tree.growths).toHaveLength(3);
        expect([run.tree.logs, run.tree.rotted]).toEqual([6, 1]);
        const hands = run.hand.find((card) => card.cardId === "forage.gentle-hands")!;
        expect(hands.targets).toEqual(expect.arrayContaining(["bracket-fungus", "heart-rot"]));
        expect((await act(token, run, { type: "play", inventoryId: hands.inventoryId })).status).toBe(400);
        run = (await act(token, run, { type: "play", inventoryId: hands.inventoryId, target: "heart-rot" })).body;
        expect(run.haul).toContainEqual({ itemId: "punk-wood", quantity: 1 });
        expect(run.tree.logs).toBe(6);
    });

    it("walking away keeps the haul and leaves the tree as the work left it for the next Run", async () => {
        const { token, me, id } = await newPlayer("walker");
        const placeId = "tile:wood-1";
        let run = (await start(token, placeId)).body;
        run = (await playCard(token, run, "forage.hack")).body;
        run = (await playCard(token, run, "forage.hack")).body;
        const left = (await act(token, run, { type: "walkAway" })).body;
        expect(left.outcome?.kind).toBe("walked");
        expect(left.outcome?.xp).toBe(0);
        expect((await act(token, left, { type: "walkAway" })).status).toBe(400);
        const mine = await me();
        for (const { itemId, quantity } of left.outcome!.haul) expect(amountOf(mine, itemId)).toBeGreaterThanOrEqual(quantity);
        expect(mine.skillXp.foraging ?? 0).toBe(0);

        // The hand is free again; the tree waits, worked.
        expect((await call("PUT", path(GEO_API_PATHS.me.hand, { skill: "foraging" }), token, { inventoryIds: mine.hands.foraging })).status).toBe(200);
        const tree = (await lookAt(token, placeId)).body;
        expect(tree.runId).toBeNull();
        expect(tree.tree.integrity).toBe(left.tree.integrity);
        expect(tree.progress).toEqual({ fatigue: left.fatigue, maxFatigue: left.maxFatigue, turn: 2 });
        expect((await savedRow(id, placeId))?.progress).toBeTruthy();

        const back = (await start(token, placeId)).body;
        expect(back.id).not.toBe(run.id);
        expect(back.tree.integrity).toBe(left.tree.integrity);
        expect(back.fatigue).toBe(left.fatigue);
        expect(back.turn).toBe(2);
        expect(back.haul).toEqual([]);
    });

    it("felling the tree gives its logs and XP, and a new tree grows in its place", async () => {
        const { token, me, id } = await newPlayer("feller");
        const placeId = "tile:wood-2";
        await lookAt(token, placeId);
        // Leave the saved tree one hit from falling.
        await inWorld((db) => {
            const row = db.one<{ tree: string }>(`SELECT tree FROM foraging_trees WHERE player_id = ? AND place_id = ?;`, id, placeId)!;
            const progress = { ...untouchedTree(JSON.parse(row.tree) as RolledTree), integrity: 1 };
            db.run(`UPDATE foraging_trees SET progress = ? WHERE player_id = ? AND place_id = ?;`, JSON.stringify(progress), id, placeId);
        });
        const run = (await start(token, placeId)).body;
        const species = CONTENT.trees[run.tree.speciesId]!;
        const felled = (await playCard(token, run, "forage.hack")).body;
        expect(felled.outcome?.kind).toBe("felled");
        expect(felled.outcome?.xp).toBe(species.xp);
        const mine = await me();
        expect(amountOf(mine, species.logs.itemId)).toBeGreaterThanOrEqual(species.logs.quantity);
        expect(mine.skillXp.foraging).toBe(species.xp);

        const next = (await lookAt(token, placeId)).body;
        expect(next.progress).toBeNull();
        expect(next.tree.integrity).toBe(next.tree.maxIntegrity);
    });

    it("ending a Run out of Fatigue keeps the haul and spends the tree: a new one grows in its place", async () => {
        const { token, me, id } = await newPlayer("tired");
        const placeId = "tile:wood-5";
        await lookAt(token, placeId);
        // Leave the saved tree one Fatigue from worn out.
        await inWorld((db) => {
            const row = db.one<{ tree: string }>(`SELECT tree FROM foraging_trees WHERE player_id = ? AND place_id = ?;`, id, placeId)!;
            const progress = { ...untouchedTree(JSON.parse(row.tree) as RolledTree), fatigue: 1 };
            db.run(`UPDATE foraging_trees SET progress = ? WHERE player_id = ? AND place_id = ?;`, JSON.stringify(progress), id, placeId);
        });
        let run = (await start(token, placeId)).body;
        run = (await playCard(token, run, "forage.hack")).body;
        expect(run.fatigue).toBe(0);
        // Catch Breath could still be played, so walking away is the player's call.
        const ended = (await act(token, run, { type: "walkAway" })).body;
        expect(ended.outcome?.kind).toBe("spent");
        expect(ended.outcome?.xp).toBe(0);
        const mine = await me();
        for (const { itemId, quantity } of ended.outcome!.haul) expect(amountOf(mine, itemId)).toBeGreaterThanOrEqual(quantity);
        const next = (await lookAt(token, placeId)).body;
        expect(next.progress).toBeNull();
        expect(next.tree.integrity).toBe(next.tree.maxIntegrity);
        expect((await start(token, placeId)).status).toBe(201);
    });

    it("a Run left open is ended as a walk-away, never lost; fishing or fighting walks away from the tree", async () => {
        const { token, me, id } = await newPlayer("wanderer");
        let run = (await start(token, "tile:wood-3")).body;
        run = (await playCard(token, run, "forage.hack")).body;
        await inWorld((db) => db.run(`UPDATE runs SET updated_at = 0 WHERE id = ?;`, run.id));
        // Anything that checks for a live Run ends it: here, picking a fight back up.
        expect((await call("GET", GEO_API_PATHS.runs.active, token)).status).toBe(200);
        const status = await inWorld((db) => db.one<{ status: string }>(`SELECT status FROM runs WHERE id = ?;`, run.id)?.status);
        expect(status).toBe("left");
        expect(JSON.parse((await savedRow(id, "tile:wood-3"))!.progress!).turn).toBe(1);

        // Fishing walks away from a tree.
        run = (await start(token, "tile:wood-4")).body;
        expect((await call("POST", GEO_API_PATHS.fishing.start, token, { placeId: "test-pond" })).status).toBe(201);
        expect((await act(token, run, { type: "walkAway" })).status).toBe(400);

        // So does a fight (from a tree, the fishing spot left first).
        run = (await start(token, "tile:wood-4")).body;
        expect(run.turn).toBe(0);
        const fight = await call<GeoRunResponse>("POST", GEO_API_PATHS.runs.start, token, { kind: "combat", enemyId: "spider" });
        expect(fight.status, JSON.stringify(fight.body)).toBe(201);
        expect((await act(token, run, { type: "walkAway" })).status).toBe(400);
        expect((await start(token, "tile:wood-4")).status).toBe(400);
        expect((await me()).hands.foraging?.length).toBeGreaterThan(0);
    });
});
