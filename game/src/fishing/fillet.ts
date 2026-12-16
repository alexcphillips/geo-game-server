import type { GeoQualityTier } from "@geo/shared";
import { CONTENT, FILLET } from "../content";
import { fishItemId, qualityFishItemId } from "../content/fishing";

/** A quality fish by its item id: its tier, and the regular fish it's cut into. Null for anything else. */
export function qualityFish(itemId: string): { tier: GeoQualityTier; regularItemId: string } | null {
    const tier = CONTENT.items[itemId]?.quality;
    if (!tier) return null;
    const fish = Object.values(CONTENT.fish).find((entry) => qualityFishItemId(entry.id, tier) === itemId);
    return fish ? { tier, regularItemId: fishItemId(fish.id) } : null;
}

/** How many regular fish `quantity` of a tier come to, rolled fish by fish. `roll(n)` is a whole number from 0 to n - 1. */
export function rollFillet(tier: GeoQualityTier, quantity: number, roll: (max: number) => number): number {
    const { min, max } = FILLET[tier];
    let total = 0;
    for (let i = 0; i < quantity; i++) total += min + roll(max - min + 1);
    return total;
}
