/**
 * How lively the fish are at a fishing spot. Steady for an hour at a time and
 * different from spot to spot, so it's worth checking another spot: a hash of
 * the place and the hour picks a level, weighted so Frenzied is rare. The app
 * shows it and the server rolls bites by it, so both use this one function.
 */

/** Lowest to highest. */
export const GEO_FISHING_ACTIVITIES = ["calm", "rippling", "active", "frenzied"] as const;
export type GeoFishingActivity = (typeof GEO_FISHING_ACTIVITIES)[number];

/** How often each level comes up, out of 100. */
const ACTIVITY_WEIGHTS: Record<GeoFishingActivity, number> = { calm: 35, rippling: 35, active: 22, frenzied: 8 };

export const GEO_FISHING_ACTIVITY_MS = 3_600_000;

/** The activity at a fishing spot (its place id) at `now` (ms). */
export function geoFishingActivity(placeId: string, now: number): GeoFishingActivity {
    const roll = hash(`${placeId}:${Math.floor(now / GEO_FISHING_ACTIVITY_MS)}`) % 100;
    let threshold = 0;
    for (const activity of GEO_FISHING_ACTIVITIES) {
        threshold += ACTIVITY_WEIGHTS[activity];
        if (roll < threshold) return activity;
    }
    return "frenzied";
}

/** FNV-1a: small, fast, and well spread for short strings. */
function hash(text: string): number {
    let value = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) {
        value ^= text.charCodeAt(i);
        value = Math.imul(value, 0x01000193);
    }
    return value >>> 0;
}
