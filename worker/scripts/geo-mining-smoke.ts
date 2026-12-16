import assert from "node:assert/strict";
import { GEO_API_PATHS, type GeoCavePoint, type GeoCaveRunView, type GeoCaveSurveyResponse, type GeoMeResponse, type GeoMiningAction } from "@geo/shared";
import { CONTENT } from "../../game/src/content";
import { startSmokeServer, step } from "./smoke-kit";

/**
 * End-to-end check of mining against the Worker: the starter mining hand,
 * Mining loadout and packed supplies; the survey; a Depths Run played by a
 * small bot (look around, dig along and down, chase ore it can see, rope the
 * shaft, refuel) and walked back out with the haul; what's locked mid-Run;
 * and a Run left alone, which dies and takes the purse. It prints what the
 * Run cost and paid, for the numbers. `npm run smoke:geo-mining`.
 */
const { call, registerPlayer, coins, sql, stop } = await startSmokeServer();

const me = async (token: string) => (await call<GeoMeResponse>("GET", GEO_API_PATHS.me.root, token)).body;
const amountOf = (body: GeoMeResponse, itemId: string) => body.inventory.filter((e) => e.itemId === itemId).reduce((sum, e) => sum + e.quantity, 0);
const packed = (body: GeoMeResponse, itemId: string) => body.supplies.contents.find((slot) => slot.itemId === itemId)?.quantity ?? 0;
const mining = GEO_API_PATHS.mining;

try {
    const player = await registerPlayer("mining");
    const token = player.accessToken;

    const start = await me(token);
    assert.equal(start.hands.mining?.length, 5, "a starter mining hand");
    assert.ok(start.wardrobe.loadouts.some((l) => l.autoFor === "mining"), "a Mining loadout tagged for auto-swap");
    assert.equal(packed(start, "rope"), 3);
    assert.equal(packed(start, "lamp-oil"), 3);
    step("starter kit: five mining cards in the hand, a Mining loadout with the Pickaxe, rope and lamp oil packed");

    const survey = await call<GeoCaveSurveyResponse>("GET", mining.caves, token);
    assert.equal(survey.status, 200);
    const depths = survey.body.caves.find((cave) => cave.id === "the-depths");
    assert.ok(depths && depths.yours === null, "the Depths, never entered");
    step(`survey: ${survey.body.caves.map((cave) => cave.name).join(", ")}; the Depths has ${depths.bands.length} bands`);

    const open = async () => {
        const response = await call<GeoCaveRunView>("POST", mining.start, token, { caveId: "the-depths" });
        assert.equal(response.status, 201, JSON.stringify(response.body));
        return response.body;
    };
    let run = await open();
    assert.equal(run.pickTier, 1, "auto-swap wore the Pickaxe");
    assert.equal(run.hand.length, 5);
    assert.deepEqual(run.position, { x: 0, y: 0 });
    assert.equal((await open()).id, run.id, "opening again resumes the same Run");
    const handChange = await call("PUT", GEO_API_PATHS.me.hand.replace(":skill", "mining"), token, { inventoryIds: [] });
    assert.equal(handChange.status, 400, "the mining hand is locked mid-Run");
    const fishing = await call("POST", GEO_API_PATHS.fishing.start, token, { tier: 1 });
    assert.equal(fishing.status, 400, "no fishing from a cave");
    step("open a Run in the Depths with the Pickaxe worn; opening again resumes it; the hand is locked and fishing refused");

    /** A step that must go through. */
    const act = async (action: GeoMiningAction) => {
        const response = await call<GeoCaveRunView>("POST", mining.actions.replace(":runId", run.id), token, action);
        assert.equal(response.status, 200, `${JSON.stringify(action)}: ${JSON.stringify(response.body)}`);
        run = response.body;
        return run;
    };
    /** A step the cave may refuse (rock too hard, nowhere to stand): the view, or null. */
    const tryAct = async (action: GeoMiningAction) => {
        const response = await call<GeoCaveRunView>("POST", mining.actions.replace(":runId", run.id), token, action);
        if (response.status !== 200) return null;
        run = response.body;
        return run;
    };
    const card = (cardId: string) => run.hand.find((c) => c.cardId === cardId)!;
    const play = (cardId: string, target?: GeoCavePoint) => tryAct({ type: "play", inventoryId: card(cardId).inventoryId, ...(target && { target }) });

    const away = await call("POST", mining.actions.replace(":runId", run.id), token, { type: "leave" });
    assert.equal(away.status, 200, "leaving at the entrance is allowed");
    assert.equal((away.body as GeoCaveRunView).outcome?.kind, "walked");
    run = await open();
    step("walk straight back out at the entrance: an empty haul");

    // Down the entrance ladder to the chamber floor.
    const startLight = run.light;
    await act({ type: "move", x: 2, y: 5 });
    await play("echo-survey");
    assert.ok(run.play?.revealed.length, "the survey found open space");
    const refused = await call("POST", mining.actions.replace(":runId", run.id), token, { type: "leave" });
    assert.equal(refused.status, 400, "no way out but the entrance");
    step(`climb down to the chamber floor and listen: ${run.play!.revealed.length} open tiles revealed; leaving from here is refused`);

    // The bot: refuel at half light, trace a glint, walk up to ore it knows and dig it out, else dig on
    // (along, and down every third dig), turning round when the rock is too hard. Home before the light runs short.
    const stats = { plays: 1, digs: 0, refused: 0, oreTiles: 0, falls: 0, roped: false, refuelled: 0, traced: 0, walked: 0 };
    const reach = (a: GeoCavePoint, b: GeoCavePoint) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    const tried = new Set<string>();
    let heading = 1;
    let digsAlong = 0;
    const returnCost = () => 3 * run.position.y + Math.abs(run.position.x) + 20;
    for (let turn = 0; turn < 60 && run.light > returnCost() + 10; turn++) {
        const here = run.position;
        const { x, y } = here;
        if (run.light < run.maxLight * 0.5 && packed(await me(token), "lamp-oil") > 0 && stats.refuelled < 3) {
            if (await play("trim-the-lamp")) stats.refuelled++;
            stats.plays++;
            continue;
        }
        const glint = run.window.glints.find((g) => reach(g, here) <= 6);
        if (glint && stats.traced < 2 && (await play("trace-the-vein", glint))) {
            stats.traced++;
            stats.plays++;
            continue;
        }
        const ore = run.window.ores.filter((o) => reach(o, here) <= 8 && !tried.has(`${o.x},${o.y}`)).sort((a, b) => reach(a, here) - reach(b, here))[0];
        if (ore) {
            tried.add(`${ore.x},${ore.y}`);
            if ((ore.x === x || ore.y === y) && reach(ore, here) <= 2 && (await play("steady-strike", ore))) {
                stats.plays++;
                stats.digs++;
                stats.oreTiles += run.play!.mined.length;
                continue;
            }
            for (const next of [{ x: ore.x - 1, y: ore.y }, { x: ore.x + 1, y: ore.y }, { x: ore.x, y: ore.y - 1 }]) {
                if (!(await tryAct({ type: "move", ...next }))) continue;
                stats.walked++;
                tried.delete(`${ore.x},${ore.y}`);
                break;
            }
            continue;
        }
        const along = { x: x + heading, y };
        const back = { x: x - heading, y };
        const below = { x, y: y + 1 };
        let dug: GeoCavePoint | null = null;
        for (const target of digsAlong >= 2 ? [below, along, back] : [along, below, back]) {
            if (!(await play("steady-strike", target))) continue;
            dug = target;
            break;
        }
        if (!dug) {
            stats.refused++;
            if (stats.refused > 5) break;
            heading = -heading;
            for (let step = 4; step > 0; step--) if (await tryAct({ type: "move", x: x + heading * step, y })) break;
            continue;
        }
        if (dug === back) heading = -heading;
        stats.plays++;
        stats.digs++;
        stats.oreTiles += run.play!.mined.length;
        digsAlong = dug === below ? 0 : digsAlong + 1;
        if (run.falls.length > 0) {
            stats.falls++;
            // Rope the first shaft: it makes the climb back cheap.
            if (!stats.roped && (await tryAct({ type: "build", supplyId: "rope", target: { x: run.position.x, y: run.position.y - 1 } }))) {
                stats.roped = true;
                stats.plays++;
            }
            continue;
        }
        // Walk into the tunnel, as far as it lets us stand.
        for (const tile of [...run.play!.dug].reverse()) if (await tryAct({ type: "move", x: tile.x, y: tile.y })) break;
    }
    const deep = { ...run.position, light: run.light, exposure: run.exposure.current, weight: run.pack.weight };
    step(
        `dug ${stats.digs} times (${stats.oreTiles} ore tiles, ${stats.falls} drops, ${stats.refused} turned back, ${stats.walked} walks to ore), traced ${stats.traced} veins, refuelled ${stats.refuelled}, rope ${stats.roped ? "rigged" : "not rigged"}: ` +
            `at (${deep.x}, ${deep.y}) in ${run.band}, light ${deep.light}/${run.maxLight}, exposure ${deep.exposure}, pack ${deep.weight}/${run.pack.capacity}`,
    );

    await act({ type: "move", x: 0, y: 0 });
    const climb = deep.light - run.light;
    await act({ type: "leave" });
    const outcome = run.outcome!;
    assert.equal(outcome.kind, "walked");
    const after = await me(token);
    for (const { itemId, quantity } of outcome.haul) assert.ok(amountOf(after, itemId) >= quantity, `${itemId} in the inventory`);
    assert.equal(after.skillXp.mining ?? 0, outcome.xp, "Mining XP");
    if (stats.roped) assert.equal(packed(after, "rope"), 2, "a rope used from the pack");
    const haul = outcome.haul.map((entry) => `${entry.quantity} ${CONTENT.items[entry.itemId]?.name ?? entry.itemId}`).join(", ") || "nothing";
    step(`walk back to the entrance (${climb} light) and out: ${haul}, +${outcome.xp} Mining XP, ${outcome.opened.length} finds opened`);
    const oil = CONTENT.items["lamp-oil"];
    const refuelled = stats.refuelled * (oil?.kind === "consumable" && oil.supply?.kind === "fuel" ? oil.supply.light : 0);
    console.log(`  numbers: ${stats.plays} plays, ${startLight + refuelled - run.light} light spent in all (start ${startLight}, +${refuelled} refuelled), deepest ${run.deepest}`);

    const back = await call<GeoCaveSurveyResponse>("GET", mining.caves, token);
    const yours = back.body.caves.find((cave) => cave.id === "the-depths")!.yours;
    assert.ok(yours && yours.deepest >= deep.y && yours.openRunId === null);
    assert.equal(yours.regrowing, stats.oreTiles, "every ore tile mined is regrowing");
    step(`the survey remembers: deepest ${yours.deepest}, ${yours.regrowing} ore tiles regrowing`);

    // A Run left alone dies, taking the purse; the XP stays.
    await coins(player.player.id, 50);
    run = await open();
    await act({ type: "move", x: 2, y: 5 });
    await sql(`UPDATE runs SET updated_at = 0 WHERE id = ?`, [run.id]);
    await call("GET", GEO_API_PATHS.runs.active, token);
    const [ended] = await sql<{ status: string }>(`SELECT status FROM runs WHERE id = ?`, [run.id]);
    assert.equal(ended?.status, "defeat");
    const dead = await me(token);
    assert.equal(dead.player.coins, 0, "the purse is lost");
    assert.equal(dead.skillXp.mining ?? 0, outcome.xp, "the XP is kept");
    step("a Run left alone dies: the purse gone, the XP kept");

    console.log("\nMining smoke passed.");
} finally {
    await stop();
}
