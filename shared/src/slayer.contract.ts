/**
 * Slayer: pay coins to hunt an enemy; after enough kills its boss comes to
 * the player on the map, and follows them until GEO_SLAYER_BOSS_MINUTES are
 * up. Beating it pays Slayer XP and its chests. Losing to it, or running out
 * of time, ends the quest. One at a time.
 *
 * A quest under way is also in `GET /geo/quests`, under GEO_SLAYER_QUEST_ID,
 * so the quest tracker shows it.
 */

/** How long the boss stays, from when it first appears on the map. */
export const GEO_SLAYER_BOSS_MINUTES = 10;

/** Slayer opens once this enemy tier does (see GeoCombatTier): its bosses are stronger than everything below. */
export const GEO_SLAYER_UNLOCK_TIER = 2;

/** The id a Slayer quest has in the quest log. Tracked like any other; never turned in. */
export const GEO_SLAYER_QUEST_ID = "slayer";

/** A quest the player could start. */
export type GeoSlayerQuest = {
    /** Pass back to `POST /geo/slayer`. */
    id: string;
    /** "Spiders II". */
    title: string;
    /** What to kill, e.g. "Giant Spider", and how many. */
    targets: string[];
    kills: number;
    boss: { name: string; sprite: string };
    /** Coins to start. */
    cost: number;
    /** The Slayer level needed. */
    level: number;
    /** Slayer XP for beating the boss. */
    xp: number;
};

/**
 * - `hunting`: kills to go.
 * - `summoned`: the boss will be there when the map is next looked at.
 * - `boss`: it's on the map, until `bossLeavesAt`.
 * - `escaped`: time ran out. Starting or abandoning clears it.
 */
export type GeoSlayerStage = "hunting" | "summoned" | "boss" | "escaped";

export type GeoActiveSlayer = {
    questId: string;
    kills: number;
    stage: GeoSlayerStage;
    /** ISO; null until the boss is on the map. */
    bossLeavesAt: string | null;
};

/** `GET /geo/slayer`, and the reply to starting or abandoning one. */
export type GeoSlayerResponse = {
    /** Whether the player has reached GEO_SLAYER_UNLOCK_TIER. */
    unlocked: boolean;
    quests: GeoSlayerQuest[];
    active: GeoActiveSlayer | null;
};

/** `POST /geo/slayer`. */
export type GeoStartSlayerRequest = { questId: string };
