import type { GeoInventoryEntry, GeoMuseum } from "@geo/shared";
import { CONTENT } from "../../../../game/src/content";
import { createRng, randomSeed } from "../../../../game/src/engine/rng";
import { AppError } from "../../../../game/src/http/AppError";
import { curationXp, CURATION_SKILL, isMuseumPiece, milestonesReached, rollMilestone } from "../../../../game/src/museum/museum";
import type { World } from "../../app";
import type { Db } from "../../db/db";
import * as chestsRepository from "../chests/chests.repository";
import * as playerRepository from "../player/player.repository";
import { assertNotInRun } from "../runs/runs.repository";
import * as sql from "./museum.sql.ts";

/**
 * The museum (Curation), kept by the Curator. A piece of gear put on display
 * leaves the inventory and is stored as it was (same id, reforge, obtained
 * date); taking it back restores it, and it stays logged. The first time an
 * item is logged it gives Curation XP, and passing a milestone of logged
 * pieces gives a chest selection. Each function runs in the caller's
 * transaction.
 */

type MuseumItemRow = { item_id: string; inventory_id: string; charges_left: number | null; reforge: string | null; obtained_at: number };

const toEntry = (row: MuseumItemRow): GeoInventoryEntry => ({
    id: row.inventory_id,
    itemId: row.item_id,
    quantity: 1,
    chargesLeft: row.charges_left,
    reforge: row.reforge,
    pet: null,
    obtainedAt: new Date(row.obtained_at).toISOString(),
});

export function findMuseum(db: Db, playerId: string): GeoMuseum {
    return {
        logged: db.all<{ item_id: string }>(sql.FIND_MUSEUM_LOG, playerId).map((row) => row.item_id),
        displayed: db.all<MuseumItemRow>(sql.FIND_MUSEUM_ITEMS, playerId).map(toEntry),
    };
}

/** Puts one owned piece of gear on display: logged (with XP and any milestone chests) the first time its item goes in. */
export function donate(world: World, playerId: string, inventoryId: string) {
    const { db } = world;
    assertNotInRun(db, playerId, "You can't use the museum mid-Run");
    const owned = playerRepository.findInventoryRow(db, playerId, inventoryId);
    if (!owned) throw AppError.notFound("You don't own that item");
    const item = CONTENT.items[owned.item_id];
    if (!isMuseumPiece(item)) throw AppError.badRequest("The museum only takes gear: weapons, armor, tools, rings and amulets");
    const row = playerRepository.takeFromInventory(db, playerId, inventoryId, 1);
    const now = Date.now();
    const shown = db.one(sql.INSERT_MUSEUM_ITEM, playerId, row.item_id, row.id, row.charges_left, row.reforge, row.obtained_at, now);
    if (!shown) throw AppError.badRequest(`A ${item!.name} is on display already`);

    const before = db.one<{ count: number }>(sql.COUNT_MUSEUM_LOG, playerId)?.count ?? 0;
    if (!db.one(sql.INSERT_MUSEUM_LOG, playerId, row.item_id, now)) return;
    playerRepository.addSkillXp(db, playerId, CURATION_SKILL, curationXp(row.item_id));
    const rng = createRng(randomSeed());
    for (const milestone of milestonesReached(before, before + 1)) {
        chestsRepository.createSelection(world, playerId, { kind: "museum", name: `Museum: ${milestone.logged} pieces` }, null, rollMilestone(milestone, rng));
    }
}

/** Takes the displayed piece of `itemId` back into the inventory, as it went in. It stays logged. */
export function takeBack(db: Db, playerId: string, itemId: string) {
    assertNotInRun(db, playerId, "You can't use the museum mid-Run");
    const row = db.one<MuseumItemRow>(sql.TAKE_MUSEUM_ITEM, playerId, itemId);
    if (!row) throw AppError.badRequest("That isn't on display");
    playerRepository.restoreItem(db, playerId, {
        inventoryId: row.inventory_id,
        itemId: row.item_id,
        quantity: 1,
        chargesLeft: row.charges_left,
        reforge: row.reforge,
        obtainedAt: row.obtained_at,
    });
}
