import { describe, expect, it } from "vitest";
import { GEO_API_PATHS, type GeoCaveRunView, type GeoCaveSurveyResponse, type GeoMeResponse, type GeoMiningAction } from "@geo/shared";
import { CONTENT, MINING } from "../../game/src/content";
import { chunkKey, toChunk } from "../../game/src/mining/cave-chunks";
import { CAVE_EXIT } from "../../game/src/mining/cave-run";
import { clearSupplySlot, setHand } from "../src/modules/player/player.repository";
import { amountOf, call, giveCoins, grant, inWorld, newPlayer, path, rowsWrittenBy } from "./helpers";

/** Mining end to end in workerd: the player's cave made on the first Run, moving through it, playing cards in it, walking out or being helped out. */

const mining = GEO_API_PATHS.mining;
const start = (token: string, caveId = "the-depths") => call<GeoCaveRunView>("POST", mining.start, token, { caveId });
const act = (token: string, run: GeoCaveRunView, action: GeoMiningAction) => call<GeoCaveRunView>("POST", path(mining.actions, { runId: run.id }), token, action);

const caveRow = (playerId: string) =>
    inWorld((db) => db.one<{ seed: number; deepest: number }>(`SELECT seed, deepest FROM caves WHERE player_id = ? AND cave_id = 'the-depths';`, playerId));
const runStatus = (runId: string) => inWorld((db) => db.one<{ status: string }>(`SELECT status FROM runs WHERE id = ?;`, runId)?.status);

const strike = CONTENT.items["card.steady-strike"];
const MAX_CHARGES = strike?.kind === "card" ? strike.maxCharges : 0;

const entrance = CONTENT.setPieces[CONTENT.caves["the-depths"]!.entrance]!;
/** On the entrance chamber's floor, by its left wall (walls give no grip): the same in every Depths cave. */
const wallSpot = { x: entrance.rows[5]!.search(/[#o]/) - entrance.start!.x + 1, y: 5 };

describe("mining", () => {
    it("makes the player's cave on the first Run and starts them at the entrance; resuming writes nothing", async () => {
        const { token, id } = await newPlayer("caver");
        expect((await call("POST", mining.start, token, {})).status).toBe(400);
        expect((await start(token, "the-moon")).status).toBe(404);

        const opened = await start(token);
        expect(opened.status, JSON.stringify(opened.body)).toBe(201);
        const run = opened.body;
        expect(run.position).toEqual({ x: 0, y: 0 });
        expect(run.band).toBe("Upper tunnels");
        expect(run.light).toBe(MINING.run.startLight);
        expect(run.outcome).toBeNull();
        const { width, height } = MINING.run.view;
        expect(run.window.rows).toHaveLength(height);
        expect(run.window.rows.every((row) => row.length === width)).toBe(true);
        // The player is in the middle of the window, on the entrance's open tile, bedrock above.
        expect(run.window.rows[(height - 1) / 2]![(width - 1) / 2]).toBe(".");
        expect(run.window.rows[0]).toMatch(/^B+$/);
        expect(await caveRow(id)).toMatchObject({ deepest: 0 });

        let resumed: GeoCaveRunView | undefined;
        expect(await rowsWrittenBy(async () => (resumed = (await start(token)).body))).toBe(0);
        expect(resumed?.id).toBe(run.id);
    });

    it("moves to a tile, writing the Run and what the lamp found, refuses bad ones, and walks out at the entrance, raising the deepest point", async () => {
        const { token, id } = await newPlayer("walker");
        let run = (await start(token)).body;
        const seed = (await caveRow(id))!.seed;

        expect((await act(token, run, { type: "move", x: 1.5, y: 0 } as GeoMiningAction)).status).toBe(400);
        expect((await act(token, run, { type: "dig" } as unknown as GeoMiningAction)).status).toBe(400);
        expect((await act(token, run, { type: "move", x: wallSpot.x - 1, y: 3 })).status).toBe(400);

        const written = await rowsWrittenBy(async () => (run = (await act(token, run, { type: "move", ...wallSpot })).body));
        expect(run.position).toEqual(wallSpot);
        expect(run.path.at(-1)).toEqual(wallSpot);
        expect(run.light).toBeLessThan(run.maxLight);
        // Down the entrance's ladder: no fall, so no health; the Run, and the chunks where the lamp found something new.
        expect(run.health.current).toBe(run.health.max);
        const knowledgeRows = await inWorld((db) => db.one<{ n: number }>(`SELECT count(*) AS n FROM cave_knowledge WHERE player_id = ?;`, id)!.n);
        expect(knowledgeRows).toBeGreaterThan(0);
        expect(written).toBeLessThanOrEqual(1 + knowledgeRows);

        // Back over ground the lamp has lit: only the Run is written.
        expect(await rowsWrittenBy(async () => (run = (await act(token, run, { type: "move", x: 0, y: 0 })).body))).toBe(1);
        const left = (await act(token, run, { type: "leave" })).body;
        expect(left.outcome).toEqual({ kind: "walked", reason: "left", haul: [], opened: [], lost: [], chests: [], lostChests: [], coinsLost: 0, xp: 0 });
        expect(left.deepest).toBeGreaterThanOrEqual(3);
        expect(await caveRow(id)).toEqual({ seed, deepest: left.deepest });
        expect((await act(token, left, { type: "leave" })).status).toBe(400);

        // The same cave next time.
        await start(token);
        expect((await caveRow(id))!.seed).toBe(seed);
    });

    it("sends only what the player knows, remembers it next Run, and shows what a reveal card finds", async () => {
        const { token, id } = await newPlayer("surveyor");
        let run = (await start(token)).body;
        const { width, height } = MINING.run.view;
        // The lamp reaches only so far: the window's bottom corners are still dark.
        expect(run.window.rows[height - 1]![0]).toBe(" ");
        expect(run.window.rows[height - 1]![width - 1]).toBe(" ");
        expect(run.lamp.radius).toBe(MINING.run.lamp.radius);
        expect((await act(token, run, { type: "move", x: 0, y: height })).body).toMatchObject({ error: expect.stringMatching(/haven't seen/) });

        run = (await act(token, run, { type: "move", ...wallSpot })).body;
        run = (await act(token, run, { type: "move", x: 0, y: 0 })).body;
        const known = run.window.rows;
        await act(token, run, { type: "leave" });
        const again = (await start(token)).body;
        expect(again.window.rows).toEqual(known);
        await act(token, again, { type: "leave" });

        const [cardId] = await grant(id, "card.echo-survey");
        await inWorld((db) => setHand(db, id, "mining", [cardId!]));
        run = (await start(token)).body;
        const played = await act(token, run, { type: "play", inventoryId: cardId! });
        expect(played.status, JSON.stringify(played.body)).toBe(200);
        run = played.body;
        for (const tile of run.play!.revealed) {
            const row = run.window.rows[tile.y - run.window.y];
            const char = row?.[tile.x - run.window.x];
            if (char !== undefined) expect(".~g").toContain(char);
        }
    });

    it("gives a depth chest once, only to a player who walks out with it; one lost to a death is there again", async () => {
        const { token, id, me } = await newPlayer("chester");
        const depth = CONTENT.caves["the-depths"]!.depthChests[0]!.depth;
        // Down to the chest and back to the entrance, by way of the stored Run.
        const deepRun = async () => {
            const run = (await start(token)).body;
            await inWorld((db) => {
                const stored = JSON.parse(db.one<{ state: string }>(`SELECT state FROM runs WHERE id = ?;`, run.id)!.state);
                stored.run.deepest = depth;
                db.run(`UPDATE runs SET state = ? WHERE id = ?;`, JSON.stringify(stored), run.id);
            });
            await act(token, run, { type: "move", ...wallSpot });
            return (await act(token, run, { type: "move", x: 0, y: 0 })).body;
        };
        let run = await deepRun();
        expect(run.pack.chests).toEqual([depth]);
        expect(run.nextChestDepth).toBeGreaterThan(depth);
        expect((await act(token, run, { type: "give-up" })).body.outcome).toMatchObject({ chests: [], lostChests: [depth] });

        await inWorld((db) => db.run(`UPDATE players SET health = 1000 WHERE id = ?;`, id));
        run = await deepRun();
        expect(run.pack.chests).toEqual([depth]);
        const before = await me();
        const { outcome } = (await act(token, run, { type: "leave" })).body;
        expect(outcome?.chests.map((chest) => chest.depth)).toEqual([depth]);
        const after = await me();
        for (const { itemId } of outcome!.chests[0]!.items) expect(amountOf(after, itemId)).toBeGreaterThan(amountOf(before, itemId));

        run = await deepRun();
        expect(run.pack.chests).toEqual([]);
        const survey = (await call<GeoCaveSurveyResponse>("GET", mining.caves, token)).body;
        expect(survey.caves[0]!.chests.filter((chest) => chest.taken)).toEqual([{ depth, taken: true }]);
    });

    it("lights a Run's lamp with more when a Headlamp is worn", async () => {
        const { token, id } = await newPlayer("lamplit");
        const [lampId] = await grant(id, "headlamp");
        await inWorld((db) => {
            // The starter Mining loadout would be worn over it.
            db.run(`DELETE FROM loadouts WHERE player_id = ?;`, id);
            db.run(`INSERT INTO equipment (player_id, slot, inventory_id) VALUES (?, 'head', ?);`, id, lampId!);
        });
        expect((await start(token)).body.maxLight).toBe(MINING.run.startLight + 60);
    });

    it("lets nothing but the entrance end a Run, and a Run left alone too long is a death: haul and purse lost, XP kept", async () => {
        const { token, id, me } = await newPlayer("lost");
        let run = (await start(token)).body;
        run = (await act(token, run, { type: "move", ...wallSpot })).body;
        expect((await act(token, run, { type: "leave" })).body).toMatchObject({ error: expect.stringMatching(/only way out is the entrance/) });
        expect((await call("POST", GEO_API_PATHS.fishing.start, token, { placeId: "test-pond" })).body).toMatchObject({ error: expect.stringMatching(/You're in a cave/) });
        expect((await start(token, "the-depths")).body.id).toBe(run.id);
        expect(await runStatus(run.id)).toBe("active");

        // Carrying ore and coins, then gone too long: the next thing that checks ends it as a death.
        await inWorld((db) => {
            const row = db.one<{ state: string }>(`SELECT state FROM runs WHERE id = ?;`, run.id)!;
            const stored = JSON.parse(row.state);
            stored.run.haul = { coal: 5 };
            stored.run.xp = 12;
            db.run(`UPDATE runs SET state = ?, updated_at = 0 WHERE id = ?;`, JSON.stringify(stored), run.id);
        });
        await giveCoins(id, 40);
        const coalBefore = amountOf(await me(), "coal");
        expect((await call("GET", GEO_API_PATHS.runs.active, token)).status).toBe(200);
        expect(await runStatus(run.id)).toBe("defeat");
        const stored = await inWorld((db) => JSON.parse(db.one<{ state: string }>(`SELECT state FROM runs WHERE id = ?;`, run.id)!.state));
        expect(stored.run.result).toMatchObject({ kind: "died", reason: "abandoned", haul: [], lost: [{ itemId: "coal", quantity: 5 }] });
        expect(stored.coinsLost).toBe(40);
        const after = await me();
        expect(after.player.coins).toBe(0);
        expect(amountOf(after, "coal")).toBe(coalBefore);
        expect(after.skillXp.mining).toBe(12);
        expect(after.health.current).toBe(Math.max(1, Math.ceil(after.health.max * 0.1)));
    });

    it("keeps a death nobody saw until the app shows it: on the next step, or from the survey", async () => {
        const survey = async (token: string) => (await call<GeoCaveSurveyResponse>("GET", mining.caves, token)).body.caves.find((cave) => cave.id === "the-depths")!.yours;
        const goStale = (runId: string) => inWorld((db) => db.run(`UPDATE runs SET updated_at = 0 WHERE id = ?;`, runId));

        // Still on the cave screen when it ran out: the step isn't taken, the death comes back once.
        const watcher = await newPlayer("watcher");
        let run = (await start(watcher.token)).body;
        await goStale(run.id);
        const ended = await act(watcher.token, run, { type: "move", ...wallSpot });
        expect(ended.status).toBe(200);
        expect(ended.body.position).toEqual(CAVE_EXIT);
        expect(ended.body.outcome).toMatchObject({ kind: "died", reason: "abandoned" });
        expect((await survey(watcher.token))?.unseenRunId).toBeNull();
        expect((await act(watcher.token, run, { type: "move", ...wallSpot })).body).toMatchObject({ error: expect.stringMatching(/left that cave/) });

        // Away when it ran out (another check ended it): the survey offers it until it's seen.
        const away = await newPlayer("away");
        run = (await start(away.token)).body;
        await goStale(run.id);
        await call("GET", GEO_API_PATHS.runs.active, away.token);
        expect(await survey(away.token)).toMatchObject({ openRunId: null, unseenRunId: run.id });
        const shown = await call<GeoCaveRunView>("GET", path(mining.run, { runId: run.id }), away.token);
        expect(shown.body.outcome).toMatchObject({ kind: "died", reason: "abandoned" });
        expect((await survey(away.token))?.unseenRunId).toBe(run.id);
        expect((await call("POST", path(mining.seen, { runId: run.id }), away.token)).status).toBe(204);
        expect((await call("POST", path(mining.seen, { runId: run.id }), away.token)).status).toBe(204);
        expect((await survey(away.token))?.unseenRunId).toBeNull();
        expect((await call("GET", path(mining.run, { runId: run.id }), watcher.token)).status).toBe(404);
    });

    it("stores a chunk's changes only while there are some", async () => {
        const { id } = await newPlayer("digger");
        const { saveChanges } = await import("../src/modules/mining/mining.repository");
        const count = () => inWorld((db) => db.one<{ n: number }>(`SELECT count(*) AS n FROM cave_chunks WHERE player_id = ?;`, id)!.n);
        await inWorld((db) => saveChanges(db, id, "the-depths", 0, 1, { tiles: { 5: "air" }, fixtures: {}, taken: {} }));
        expect(await count()).toBe(1);
        await inWorld((db) => saveChanges(db, id, "the-depths", 0, 1, { tiles: {}, fixtures: {}, taken: {} }));
        expect(await count()).toBe(0);
    });

    it("plays a card: swaps to the pickaxe, digs, drops the player, and saves the charge and the dug chunk for the next Run", async () => {
        const { token, id, me } = await newPlayer("picker");
        const [cardId] = await grant(id, "card.steady-strike");
        await inWorld((db) => setHand(db, id, "mining", [cardId!]));

        let run = (await start(token)).body;
        expect(run.pickTier).toBe(1);
        expect(run.hand).toMatchObject([{ inventoryId: cardId, cardId: "steady-strike", chargesLeft: MAX_CHARGES }]);
        expect(run.exposure).toMatchObject({ kind: "heat", current: 0, max: MINING.run.exposure.max });
        expect(run.supplies).toEqual([
            { itemId: "rope", name: "Rope", kind: "rope", quantity: 3 },
            { itemId: "lamp-oil", name: "Lamp Oil", kind: "fuel", quantity: 3 },
            { itemId: "torch", name: "Torch", kind: "torch", quantity: 6 },
        ]);
        const state = await me();
        expect(state.inventory.find((entry) => entry.id === state.equipment.mainHand)?.itemId).toBe("pickaxe");
        expect((await call("PUT", path(GEO_API_PATHS.me.equipmentSlot, { slot: "mainHand" }), token, { inventoryId: null })).status).toBe(400);

        run = (await act(token, run, { type: "move", ...wallSpot })).body;
        expect((await act(token, run, { type: "play", inventoryId: cardId!, target: { x: 1.5, y: 3 } } as GeoMiningAction)).status).toBe(400);
        expect((await act(token, run, { type: "play", inventoryId: cardId!, supplyId: 5 } as unknown as GeoMiningAction)).status).toBe(400);
        expect((await act(token, run, { type: "play", inventoryId: "nope", target: { x: wallSpot.x - 3, y: 3 } })).status).toBe(400);

        // Down through the chamber floor under them.
        const wall = { x: wallSpot.x, y: wallSpot.y + 1 };
        const played = await act(token, run, { type: "play", inventoryId: cardId!, target: { x: wallSpot.x, y: wallSpot.y + 1 } });
        expect(played.status, JSON.stringify(played.body)).toBe(200);
        run = played.body;
        expect(run.play?.dug[0]).toEqual({ ...wall, tile: "#" });
        // The floor is gone: they drop into the hole (how far is the noise's).
        expect(run.falls[0]?.from).toEqual(wallSpot);
        expect(run.position.x).toBe(wallSpot.x);
        expect(run.position.y).toBeGreaterThan(wallSpot.y);
        expect(run.hand[0]?.chargesLeft).toBe(MAX_CHARGES - 1);
        const tileAt = (view: GeoCaveRunView, point: { x: number; y: number }) => view.window.rows[point.y - view.window.y]![point.x - view.window.x];
        expect(tileAt(run, wall)).toBe(".");

        const charges = await inWorld((db) => db.one<{ charges_left: number }>(`SELECT charges_left FROM inventory WHERE id = ?;`, cardId!)?.charges_left);
        expect(charges).toBe(MAX_CHARGES - 1);
        expect(await inWorld((db) => db.one<{ n: number }>(`SELECT count(*) AS n FROM cave_chunks WHERE player_id = ?;`, id)!.n)).toBeGreaterThan(0);

        // No climbing bare rock out of the hole: walking back is refused, so they give up, a death.
        expect((await act(token, run, { type: "move", ...CAVE_EXIT })).status).toBe(400);
        expect((await act(token, run, { type: "give-up" })).body.outcome).toMatchObject({ kind: "died", reason: "gave-up" });
        const again = (await start(token)).body;
        expect(again.id).not.toBe(run.id);
        expect(tileAt(again, wall)).toBe(".");
    });

    it("mines ore into the pack, gives the haul on walking out, and regrows the deposit by the next Run's start", async () => {
        const { token, id, me } = await newPlayer("prospector");
        const [cardId] = await grant(id, "card.steady-strike");
        await inWorld((db) => setHand(db, id, "mining", [cardId!]));
        // The chamber wall beside their feet, made ore.
        const wall = { x: wallSpot.x - 1, y: wallSpot.y };
        const at = toChunk(wall.x, wall.y);
        // The tile past it is the noise's (it could be ore too): bedrock stops the strike at the wall, and stands beside the head (the set piece's ore).
        const past = toChunk(wall.x - 1, wall.y);
        const feet = toChunk(wall.x, wall.y - 1);
        expect([past.cx, past.cy, feet.cx, feet.cy]).toEqual([at.cx, at.cy, at.cx, at.cy]);
        const { saveChanges } = await import("../src/modules/mining/mining.repository");
        await start(token).then(({ body }) => act(token, body, { type: "leave" }));
        await inWorld((db) => saveChanges(db, id, "the-depths", at.cx, at.cy, { tiles: { [at.index]: "ore", [past.index]: "bedrock", [feet.index]: "bedrock" }, fixtures: {}, taken: {} }));

        let run = (await start(token)).body;
        expect(run.pack).toEqual({ weight: 0, capacity: MINING.run.pack.capacity, haul: [], finds: [], chests: [] });
        run = (await act(token, run, { type: "move", ...wallSpot })).body;
        const played = await act(token, run, { type: "play", inventoryId: cardId!, target: { x: wallSpot.x - 1, y: wallSpot.y } });
        expect(played.status, JSON.stringify(played.body)).toBe(200);
        run = played.body;
        const [mined] = run.play!.mined;
        expect(mined).toMatchObject(wall);
        expect(run.pack.haul).toEqual([{ itemId: mined!.itemId, quantity: mined!.quantity, weight: expect.any(Number) }]);
        const changes = await inWorld((db) =>
            JSON.parse(db.one<{ changes: string }>(`SELECT changes FROM cave_chunks WHERE player_id = ? AND chunk = ?;`, id, chunkKey(at.cx, at.cy))!.changes),
        );
        expect(changes.taken[at.index]).toBeGreaterThan(Date.now());

        // Dropping nothing is refused.
        expect((await act(token, run, { type: "drop", itemId: mined!.itemId, quantity: 0 })).status).toBe(400);
        const before = amountOf(await me(), mined!.itemId);
        run = (await act(token, run, { type: "move", x: 0, y: 0 })).body;
        const left = (await act(token, run, { type: "leave" })).body;
        const deposit = CONTENT.caves["the-depths"]!.bands[0]!.deposits.find((entry) => entry.itemId === mined!.itemId)!;
        expect(left.outcome).toMatchObject({ kind: "walked", haul: [{ itemId: mined!.itemId, quantity: mined!.quantity }], xp: deposit.xp });
        expect((await me()).skillXp.mining).toBe(deposit.xp);
        expect(amountOf(await me(), mined!.itemId)).toBe(before + mined!.quantity);

        // Its time come, the deposit refills the tile as generation made it (here, the wall's rock) when the next Run starts.
        await inWorld((db) =>
            db.run(`UPDATE cave_chunks SET changes = ? WHERE player_id = ? AND chunk = ?;`, JSON.stringify({ ...changes, taken: { [at.index]: 0 } }), id, chunkKey(at.cx, at.cy)),
        );
        const again = (await start(token)).body;
        expect(again.window.rows[wall.y - again.window.y]![wall.x - again.window.x]).toBe("#");
    });

    it("builds from the supplies packed at camp: repacking is refused mid-Run, and what's left stays packed", async () => {
        const CAMP = { latitude: 51.50713, longitude: -0.12794 };
        const { token, id, me } = await newPlayer("rigger");
        await grant(id, "rope", 4);
        await inWorld((db) => {
            // Unpack the starter kit's supplies, unreturned.
            for (const starter of [0, 1, 2]) clearSupplySlot(db, id, starter);
        });
        const slot = path(GEO_API_PATHS.me.supplySlot, { slot: 0 });

        // Owned but not packed: the Run brings none.
        let run = (await start(token)).body;
        expect(run.supplies).toEqual([]);
        await act(token, run, { type: "leave" });

        await call("PUT", GEO_API_PATHS.me.camp, token, { position: CAMP });
        expect((await call("PUT", slot, token, { itemId: "bread", quantity: 1, position: CAMP })).status).toBe(400);
        expect((await call("PUT", path(GEO_API_PATHS.me.supplySlot, { slot: 3 }), token, { itemId: "rope", quantity: 1, position: CAMP })).status).toBe(400);
        const packed = await call<GeoMeResponse>("PUT", slot, token, { itemId: "rope", quantity: 3, position: CAMP });
        expect(packed.body.supplies).toEqual({ slots: 3, contents: [{ slot: 0, itemId: "rope", quantity: 3 }] });
        expect(amountOf(packed.body, "rope")).toBe(1);

        run = (await start(token)).body;
        expect(run.supplies).toEqual([{ itemId: "rope", name: "Rope", kind: "rope", quantity: 3 }]);
        expect((await call("PUT", slot, token, { itemId: "rope", quantity: 1, position: CAMP })).status).toBe(400);
        expect((await call("DELETE", slot, token)).status).toBe(400);

        // Down the right of the entrance ladder: open to the chamber floor.
        const played = await act(token, run, { type: "build", supplyId: "rope", target: { x: 1, y: 1 } });
        expect(played.status, JSON.stringify(played.body)).toBe(200);
        expect(played.body.play?.used).toBe("rope");
        expect(played.body.supplies).toEqual([{ itemId: "rope", name: "Rope", kind: "rope", quantity: 2 }]);
        expect((await me()).supplies.contents).toEqual([{ slot: 0, itemId: "rope", quantity: 2 }]);
        expect(amountOf(await me(), "rope")).toBe(1);

        await act(token, played.body, { type: "leave" });
        const unpacked = await call<GeoMeResponse>("DELETE", slot, token);
        expect(unpacked.body.supplies.contents).toEqual([]);
        expect(amountOf(unpacked.body, "rope")).toBe(3);
    });

    it("surveys every cave type: its bands and deposits, and the player's cave as they left it", async () => {
        const { token, id } = await newPlayer("surveyor");
        const survey = () => call<GeoCaveSurveyResponse>("GET", mining.caves, token);
        const fresh = await survey();
        expect(fresh.status).toBe(200);
        const depths = fresh.body.caves.find((cave) => cave.id === "the-depths")!;
        expect(fresh.body.caves).toHaveLength(Object.keys(CONTENT.caves).length);
        expect(depths).toMatchObject({ name: "The Depths", exposure: { kind: "heat", max: MINING.run.exposure.max }, yours: null });
        const [upper] = depths.bands;
        expect(upper).toMatchObject({ fromDepth: 0, finds: [{ itemId: "uncut-geode" }] });
        expect(upper!.deposits.reduce((sum, entry) => sum + entry.share, 0)).toBeCloseTo(1);

        const run = (await start(token)).body;
        const now = Date.now();
        await inWorld((db) =>
            db.run(
                `INSERT INTO cave_chunks (player_id, cave_id, chunk, changes) VALUES (?, 'the-depths', '9,9', ?);`,
                id,
                JSON.stringify({ tiles: {}, fixtures: {}, taken: { 1: now - 1_000, 2: now + 60_000, 3: now + 120_000 } }),
            ),
        );
        const yours = (await survey()).body.caves.find((cave) => cave.id === "the-depths")!.yours;
        expect(yours).toEqual({ deepest: 0, regrown: 1, regrowing: 2, nextRegrowAt: new Date(now + 60_000).toISOString(), openRunId: run.id, unseenRunId: null });
        await act(token, run, { type: "leave" });
        expect((await survey()).body.caves.find((cave) => cave.id === "the-depths")!.yours?.openRunId).toBeNull();
    });
});
