import { describe, expect, it } from "vitest";
import { GEO_API_PATHS, GEO_SLAYER_QUEST_ID, type GeoQuestsResponse, type GeoRunResponse, type GeoSlayerResponse, type GeoWorldResponse } from "@geo/shared";
import { CONTENT } from "../../game/src/content";
import { hasArt } from "../../game/src/world/spawns";
import type { BattleState } from "../../game/src/engine/engine.types";
import { addSkillXp } from "../src/modules/player/player.repository";
import { findKillTargets } from "../src/modules/quests/quests.repository";
import { recordSlayerWin } from "../src/modules/slayer/slayer.repository";
import { call, giveCoins, inWorld, newPlayer, path } from "./helpers";

/** Slayer, end to end: pay, hunt, the boss, its chest. */

const HERE = { latitude: 51.5007, longitude: -0.1246 };
const FAR = { latitude: 51.52, longitude: -0.1246 };
const slayer = GEO_API_PATHS.slayer;
const { runs } = GEO_API_PATHS;

const start = (token: string, questId = "spiders.1") => call<GeoSlayerResponse & { error?: string }>("POST", slayer, token, { questId });
const view = async (token: string) => (await call<GeoSlayerResponse>("GET", slayer, token)).body;
const spawnsAt = async (token: string, point = HERE) =>
    (await call<GeoWorldResponse>("GET", `${GEO_API_PATHS.world}?latitude=${point.latitude}&longitude=${point.longitude}`, token)).body.spawns;
const bossOf = async (token: string, point = HERE) => (await spawnsAt(token, point)).find((spawn) => spawn.enemyId === "broodmother");
const hunt = (playerId: string, count = 10) =>
    inWorld((db) => recordSlayerWin(db, playerId, Array.from({ length: count }, () => "spider"), null));
const fight = (token: string, spawnId: string) => call<GeoRunResponse>("POST", runs.start, token, { kind: "combat", spawnId, position: HERE });

/** A player who has paid, hunted, and has the boss on the map. */
async function withBoss() {
    const player = await newPlayer("slayer");
    await unlock(player.id);
    await giveCoins(player.id, 150);
    expect((await start(player.token)).status).toBe(201);
    await hunt(player.id);
    const boss = await bossOf(player.token);
    if (!boss) throw new Error("No boss on the map");
    return { ...player, boss };
}

/** Sets the open fight so the next exchange ends it: the boss on 1 health, or the player. */
const nearlyOver = (runId: string, loser: "enemy" | "player") =>
    inWorld((db) => {
        const state = JSON.parse(db.one<{ state: string }>(`SELECT state FROM runs WHERE id = ?;`, runId)!.state) as BattleState;
        for (const combatant of state.combatants) {
            if (combatant.side === loser) combatant.health = 1;
            // A player left standing at full health wins the exchange whoever is faster.
            else if (combatant.side === "player") combatant.health = 100;
        }
        db.run(`UPDATE runs SET state = ? WHERE id = ?;`, JSON.stringify(state), runId);
    });

async function fightOut(token: string, run: GeoRunResponse["run"]) {
    for (let turns = 0; run.status === "active" && turns < 20; turns++) {
        const card = run.hand.find((entry) => entry.playable)!;
        run = (await call<GeoRunResponse>("POST", path(runs.turns, { runId: run.id }), token, { inventoryId: card.inventoryId })).body.run;
    }
    return run;
}

/** Opens tier 2, and so Slayer: Combat 5 and Trial I turned in. */
const unlock = (playerId: string) =>
    inWorld((db) => {
        addSkillXp(db, playerId, "combat", 1000);
        db.run(`INSERT INTO player_quests (player_id, quest_id, started_at, claimed_at) VALUES (?, 'trial-1', 1, 1);`, playerId);
    });

describe("Slayer", () => {
    it("opens with tier 2: the combat level and Trial I both", async () => {
        const { token, id } = await newPlayer("novice");
        await giveCoins(id, 100);
        await inWorld((db) => addSkillXp(db, id, "combat", 1000));
        expect((await view(token)).unlocked).toBe(false);
        expect((await start(token)).body.error).toBe("Slayer opens with tier 2 enemies");
        await unlock(id);
        expect((await view(token)).unlocked).toBe(true);
        expect((await start(token)).status).toBe(201);
    });

    it("has bosses stronger than everything in tier 1", () => {
        const tierOne = Object.values(CONTENT.enemies).filter((enemy) => enemy.tier === 1);
        for (const { tiers } of Object.values(CONTENT.slayer)) {
            for (const { boss } of tiers) {
                const { stats, tier } = CONTENT.enemies[boss]!;
                expect(tier).toBeGreaterThan(1);
                for (const enemy of tierOne) {
                    expect(stats.maxHealth).toBeGreaterThan(enemy.stats.maxHealth!);
                    expect(stats.attack).toBeGreaterThan(enemy.stats.attack!);
                }
            }
        }
    });

    it("costs coins to start, one at a time, at the level it needs", async () => {
        const { token, id, me } = await newPlayer("hunter");
        await unlock(id);
        expect((await start(token)).body.error).toBe("Not enough coins");
        await giveCoins(id, 1000);
        expect((await start(token, "spiders.2")).body.error).toBe("You need Slayer 3");
        expect((await start(token, "nothing")).status).toBe(400);

        const started = await start(token);
        expect(started.status).toBe(201);
        expect(started.body.active).toEqual({ questId: "spiders.1", kills: 0, stage: "hunting", bossLeavesAt: null });
        expect((await me()).player.coins).toBe(900);
        expect((await start(token)).body.error).toMatch(/already/);

        const dropped = await call<GeoSlayerResponse>("DELETE", slayer, token);
        expect(dropped.body.active).toBeNull();
        expect((await me()).player.coins).toBe(900);

        await inWorld((db) => addSkillXp(db, id, "slayer", 300));
        expect((await start(token, "spiders.2")).status).toBe(201);
    });

    it("counts its targets only, pulls them into spawns, and shows in the quest log, tracked", async () => {
        const { token, id } = await newPlayer("tracker");
        await unlock(id);
        await giveCoins(id, 100);
        await start(token);
        await inWorld((db) => recordSlayerWin(db, id, ["green-slime"], null));
        expect((await view(token)).active?.kills).toBe(0);
        await hunt(id, 3);
        expect((await view(token)).active?.kills).toBe(3);
        expect(await inWorld((db) => findKillTargets(db, id))).toContain("spider");

        const log = (await call<GeoQuestsResponse>("GET", GEO_API_PATHS.quests.root, token)).body.quests;
        const entry = log.find((quest) => quest.id === GEO_SLAYER_QUEST_ID);
        expect(entry?.objectives).toEqual([{ id: "kill", label: "Kill Giant Spider", current: 3, target: 10 }]);
        expect(log.filter((quest) => quest.tracked)).toEqual([entry]);

        const other = log.find((quest) => quest.id !== GEO_SLAYER_QUEST_ID)!;
        const after = (await call<GeoQuestsResponse>("PUT", path(GEO_API_PATHS.quests.track, { questId: other.id }), token)).body.quests;
        expect(after.filter((quest) => quest.tracked).map((quest) => quest.id)).toEqual([other.id]);

        expect((await hunt(id)).summoned).toBe("Broodmother");
        expect((await view(token)).active?.stage).toBe("summoned");
        expect(await inWorld((db) => findKillTargets(db, id))).not.toContain("spider");
    });

    it("keeps the boss by the player, with the same deadline", async () => {
        const { token, boss } = await withBoss();
        expect((await bossOf(token))?.id).toBe(boss.id);
        const followed = await bossOf(token, FAR);
        expect(followed?.id).toBe(boss.id);
        expect(Math.abs(followed!.latitude - FAR.latitude)).toBeLessThan(0.001);
        expect(followed!.despawnsAt).toBe(boss.despawnsAt);
        const { active } = await view(token);
        expect(active).toMatchObject({ stage: "boss", bossLeavesAt: boss.despawnsAt });
    });

    it("pays Slayer XP and chests for the boss, and frees the player for another", async () => {
        const { token, me, boss } = await withBoss();
        const run = (await fight(token, boss.id)).body.run;
        expect(run.status).toBe("active");
        await nearlyOver(run.id, "enemy");
        const won = await fightOut(token, run);
        expect(won.status).toBe("victory");
        expect(won.rewards?.xp).toContainEqual({ skill: "slayer", amount: 75 });
        expect(won.rewards?.items).toEqual([]);
        expect(won.rewards?.chests?.chests.length).toBeGreaterThanOrEqual(2);
        expect((await me()).skillXp.slayer).toBe(75);
        expect((await view(token)).active).toBeNull();
        expect(await bossOf(token)).toBeUndefined();
    });

    it("lets a fled boss be fought again, but one that wins is gone with the quest", async () => {
        const { token, boss } = await withBoss();
        const first = (await fight(token, boss.id)).body.run;
        // Not mid-fight: that might be the boss it's about.
        expect((await call("DELETE", slayer, token)).status).toBe(400);
        await call("POST", path(runs.flee, { runId: first.id }), token);
        expect((await view(token)).active?.stage).toBe("boss");

        const second = (await fight(token, boss.id)).body.run;
        await nearlyOver(second.id, "player");
        expect((await fightOut(token, second)).status).toBe("defeat");
        expect((await view(token)).active).toBeNull();
        expect(await bossOf(token)).toBeUndefined();
    });

    it("loses the boss when time runs out, though a fight begun in time still counts", async () => {
        const { token, id, boss, me } = await withBoss();
        const run = (await fight(token, boss.id)).body.run;
        await inWorld((db) => db.run(`UPDATE player_slayer SET boss_leaves_at = 1 WHERE player_id = ?;`, id));
        expect((await view(token)).active?.stage).toBe("escaped");
        await nearlyOver(run.id, "enemy");
        expect((await fightOut(token, run)).status).toBe("victory");
        expect((await me()).skillXp.slayer).toBe(75);

        await giveCoins(id, 200);
        await start(token);
        await hunt(id);
        expect((await bossOf(token))).toBeDefined();
        await inWorld((db) => {
            db.run(`UPDATE player_slayer SET boss_leaves_at = 1 WHERE player_id = ?;`, id);
            db.run(`UPDATE spawns SET despawns_at = 1 WHERE player_id = ? AND enemy_id = 'broodmother';`, id);
        });
        expect(await bossOf(token)).toBeUndefined();
        expect((await start(token)).status).toBe(201);
    });

    it("takes the boss off the map when the quest is given up", async () => {
        const { token } = await withBoss();
        expect((await call("DELETE", slayer, token)).status).toBe(200);
        expect(await bossOf(token)).toBeUndefined();
    });

    it("hunts and summons only enemies the app can draw", () => {
        for (const { tiers } of Object.values(CONTENT.slayer)) {
            for (const { targets, boss } of tiers) expect([...targets, boss].filter((enemyId) => !hasArt(enemyId))).toEqual([]);
        }
    });
});
