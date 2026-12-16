import assert from "node:assert/strict";
import { GEO_API_PATHS, type GeoForagingAction, type GeoForagingRunView, type GeoForagingTreeView, type GeoMeResponse, type GeoRunResponse } from "@geo/shared";
import { CONTENT } from "../../game/src/content";
import { startSmokeServer, step } from "./smoke-kit";

/**
 * End-to-end check of foraging against the Worker: the starter Felling Axe
 * and hand, a place's tree saved between looks, a Run's charges, walking away
 * with the haul and coming back to the tree as it was left, felling it for
 * its logs and XP and a new tree in its place, and a fight walking away from
 * a tree. `npm run smoke:geo-foraging`.
 */
const { call, registerPlayer, sql, stop } = await startSmokeServer();

const me = async (token: string) => (await call<GeoMeResponse>("GET", GEO_API_PATHS.me.root, token)).body;
const amountOf = (body: GeoMeResponse, itemId: string) => body.inventory.filter((e) => e.itemId === itemId).reduce((sum, e) => sum + e.quantity, 0);
const foraging = GEO_API_PATHS.foraging;

try {
    const player = await registerPlayer("foraging");
    const token = player.accessToken;
    const placeId = `smoke:wood:${player.player.id}`;

    const start = await me(token);
    assert.equal(start.hands.foraging?.length, 5, "a starter foraging hand");
    assert.ok(start.wardrobe.loadouts.some((l) => l.autoFor === "foraging"), "a Foraging loadout tagged for auto-swap");
    step("starter kit: five foraging cards in the hand, a Foraging loadout with the Felling Axe");

    const look = async () => {
        const response = await call<GeoForagingTreeView>("POST", foraging.tree, token, { placeId });
        assert.equal(response.status, 200, JSON.stringify(response.body));
        return response.body;
    };
    const first = await look();
    assert.deepEqual(await look(), first, "looking again shows the same tree");
    step(`the place's tree: ${first.tree.name} (${first.tree.traits.map((t) => t.name).join(", ") || "no visible traits"}), the same on a second look`);

    const open = async () => {
        const response = await call<GeoForagingRunView>("POST", foraging.start, token, { placeId });
        assert.equal(response.status, 201, JSON.stringify(response.body));
        return response.body;
    };
    let run = await open();
    assert.equal(run.axe.name, "Felling Axe", "auto-swap wore the axe");
    assert.equal(run.tree.speciesId, first.tree.speciesId);
    assert.equal((await open()).id, run.id, "opening again resumes the same Run");
    const handChange = await call("PUT", GEO_API_PATHS.me.hand.replace(":skill", "foraging"), token, { inventoryIds: [] });
    assert.equal(handChange.status, 400, "the foraging hand is locked mid-Run");
    const axeChange = await call("PUT", GEO_API_PATHS.me.equipmentSlot.replace(":slot", "mainHand"), token, { inventoryId: null });
    assert.equal(axeChange.status, 400, "the axe is locked mid-Run");
    step("open a Run on it with the Felling Axe worn; opening again resumes it; the hand and the axe are locked");

    const act = async (action: GeoForagingAction) => {
        const response = await call<GeoForagingRunView>("POST", foraging.actions.replace(":runId", run.id), token, action);
        assert.equal(response.status, 200, JSON.stringify(response.body));
        run = response.body;
        return run;
    };
    const play = (cardId: string) => act({ type: "play", inventoryId: run.hand.find((c) => c.cardId === cardId)!.inventoryId });

    const hack = run.hand.find((c) => c.cardId === "forage.hack")!;
    await play("forage.hack");
    await play("forage.hack");
    const worked = run.tree.integrity;
    assert.ok(worked < run.tree.maxIntegrity);
    await act({ type: "walkAway" });
    assert.equal(run.outcome?.kind, "walked");
    assert.equal(run.outcome?.xp, 0, "walking away gives no XP");
    const afterWalk = await me(token);
    assert.equal(afterWalk.inventory.find((e) => e.id === hack.inventoryId)?.chargesLeft, hack.chargesLeft - 2, "charges saved");
    for (const { itemId, quantity } of run.outcome!.haul) assert.ok(amountOf(afterWalk, itemId) >= quantity, `${itemId} in the inventory`);
    step(`two Hacks (${run.tree.maxIntegrity} → ${worked} Integrity), then walk away: haul kept, no XP, charges saved`);

    const back = await look();
    assert.equal(back.tree.integrity, worked, "the tree keeps the work");
    assert.equal(back.progress?.turn, 2);
    run = await open();
    assert.equal(run.tree.integrity, worked);
    assert.equal(run.turn, 2, "and the turns played");
    step("coming back: the tree is as the work left it, and a new Run picks up from there");

    // Fell it: Hack until it's down, catching breath once when tired.
    for (let turns = 0; !run.outcome; turns++) {
        assert.ok(turns < 30, "the tree didn't fall");
        const hackNow = run.hand.find((c) => c.cardId === "forage.hack")!;
        if (hackNow.blocked === "Too tired") await play("forage.catch-breath");
        else await play("forage.hack");
    }
    const species = CONTENT.trees[run.tree.speciesId]!;
    assert.equal(run.outcome.kind, "felled", run.outcome.reason);
    assert.equal(run.outcome.xp, species.xp);
    const afterFall = await me(token);
    assert.ok(amountOf(afterFall, species.logs.itemId) >= species.logs.quantity, "logs in the inventory");
    assert.equal(afterFall.skillXp.foraging, species.xp, "foraging XP");
    const next = await look();
    assert.equal(next.progress, null, "a new tree grows in its place");
    assert.equal(next.tree.integrity, next.tree.maxIntegrity);
    step(`felled the ${species.name.toLowerCase()} in ${run.outcome.turns} turns: ${amountOf(afterFall, species.logs.itemId)} logs, +${species.xp} foraging XP, a new ${next.tree.name.toLowerCase()} in its place`);

    // A Run left open is walked away from, never lost.
    run = await open();
    await play("forage.hack");
    await sql(`UPDATE runs SET updated_at = 0 WHERE id = ?`, [run.id]);
    await call("GET", GEO_API_PATHS.runs.active, token);
    const [ended] = await sql<{ status: string }>(`SELECT status FROM runs WHERE id = ?`, [run.id]);
    assert.equal(ended?.status, "left");
    assert.equal((await look()).progress?.turn, 1);
    step("a Run left open for too long ends as a walk-away, the tree keeping its work");

    // A fight walks away from the tree.
    run = await open();
    const fight = await call<GeoRunResponse>("POST", GEO_API_PATHS.runs.start, token, { kind: "combat", enemyId: "spider" });
    assert.equal(fight.status, 201, JSON.stringify(fight.body));
    const gone = await call("POST", foraging.actions.replace(":runId", run.id), token, { type: "walkAway" });
    assert.equal(gone.status, 400, "the foraging Run ended when the fight started");
    const refused = await call("POST", foraging.start, token, { placeId });
    assert.equal(refused.status, 400, "no foraging mid-fight");
    await call("POST", GEO_API_PATHS.runs.flee.replace(":runId", fight.body.run.id), token);
    step("starting a fight walks away from the tree; foraging is refused mid-fight");

    console.log("\nForaging smoke passed.");
} finally {
    await stop();
}
