import { CONTENT, CURATION } from "../content";
import type { ItemDef } from "../content/content.types";
import type { ChestOffer } from "../content/models";
import { rollPools, type RolledChest } from "../combat/combatants";
import type { Rng } from "../engine/rng";

/**
 * The museum's rules (Curation). Only results go on display: gear, which is
 * weapons, armor, tools, rings and amulets. Never materials, talismans, pets,
 * food or fish (the fish log is the Angler's, with rewards of its own).
 */

export const CURATION_SKILL = "curation";

/** Whether an item can go on display. */
export const isMuseumPiece = (item: ItemDef | undefined): boolean => item?.kind === "equipment";

/** Curation XP for logging this item the first time. */
export function curationXp(itemId: string): number {
    const item = CONTENT.items[itemId];
    return item ? CURATION.xp[item.rarity] : 0;
}

/** The milestones passed going from `before` to `after` logged pieces. */
export const milestonesReached = (before: number, after: number) => CURATION.milestones.filter((milestone) => milestone.logged > before && milestone.logged <= after);

/** A milestone's chest selection, rolled now so reopening the app can't reroll it. */
export function rollMilestone(milestone: { offers: ChestOffer[] }, rng: Rng): RolledChest[] {
    return milestone.offers
        .filter((offer) => rng.chance(offer.chance))
        .map((offer) => {
            const tier = CONTENT.chestTiers[offer.tier]!;
            return { tier: offer.tier, name: tier.name, cost: tier.cost, items: rollPools(offer.pools, rng) };
        });
}
