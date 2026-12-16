/**
 * The daily rift: once a UTC day, after walking far enough, a player opens a
 * temporary skill spot of their choice where they stand, for players who
 * live nowhere near a mine or water. It works like any place of its kind,
 * reach included, and only its owner sees it.
 */

/** The skills a rift can open. */
export const GEO_RIFT_SKILLS = ["mining", "fishing", "foraging", "farming"] as const;
export type GeoRiftSkill = (typeof GEO_RIFT_SKILLS)[number];

/** An opened rift spot. `id` is its place id (fishing activity, foraging's tree). */
export type GeoRiftSpot = {
    id: string;
    skill: GeoRiftSkill;
    latitude: number;
    longitude: number;
    /** ISO time it closes. */
    closesAt: string;
};

/** `GET /geo/rift`: today's walking toward the rift, and the open spot, if any. */
export type GeoRiftResponse = {
    /** Counted walking today (UTC), up to `goalMetres`. */
    walkedMetres: number;
    goalMetres: number;
    /** Today's rift has been opened; the next comes at `nextDayAt`. */
    usedToday: boolean;
    /** ISO time of the next UTC midnight, when walking and the rift reset. */
    nextDayAt: string;
    /** Open now (possibly yesterday's, still running), or null. */
    spot: GeoRiftSpot | null;
    /** How long a spot lasts once opened, in hours. */
    openHours: number;
};

/** `POST /geo/rift`: open today's rift spot here. Returns GeoRiftResponse. */
export type GeoOpenRiftRequest = {
    skill: GeoRiftSkill;
    latitude: number;
    longitude: number;
};
