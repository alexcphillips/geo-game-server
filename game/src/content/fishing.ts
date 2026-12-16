import type { GeoFarmWeather, GeoFishIntent, GeoFishTime, GeoQualityTier } from "@geo/shared";
import type { Rarity } from "./content.types";
import type { FISH_TRAITS } from "./data.schema";

/**
 * Rod fishing's types and ids. The fish themselves are `data/fish/`, the
 * cards `data/cards/fishing/`, and every tuning number
 * `data/config/fishing.ts` (exported from `content/index.ts`).
 *
 * Fishing cards are hard-coded rules (`fishing/fishing-run.ts`) keyed by
 * card id, not engine effects: the fishing engine additions (meters, intent
 * events, conditions) replace that switch later. So a fishing card's rules
 * can't be written in its file, and every fishing card file must be one of
 * FISHING_CARD_IDS (checked at boot).
 */

export type FishTrait = (typeof FISH_TRAITS)[number];

/** Each trait's name and rule, for the fish's item page and the fight. */
export const FISH_TRAIT_TEXT: Record<FishTrait, { name: string; text: string }> = {
    slippery: { name: "Slippery", text: "Tension drops by 1 every turn." },
    linebreaker: { name: "Line-Breaker", text: "Its Thrash adds 2 more Tension." },
    deepdiver: { name: "Deep Diver", text: "Your progress is halved until it's Exhausted." },
    skittish: { name: "Skittish", text: "End a turn with the line straining and it Runs next." },
    acrobat: { name: "Acrobat", text: "A Jump on a slack line throws the hook, unless it's Hooked." },
    bulldog: { name: "Bulldog", text: "Its Dive takes back three times the line." },
};

export type FishDef = {
    id: string;
    name: string;
    rarity: Rarity;
    stamina: number;
    /** Scales every move it makes. */
    strength: number;
    /** Starting Distance; it escapes at this + 5. */
    distance: number;
    /** How often it picks each move. */
    moves: Record<GeoFishIntent, number>;
    traits: FishTrait[];
    /** Empty: any time. */
    times: GeoFishTime[];
    /** Empty: any weather. */
    weather: GeoFarmWeather[];
    /** Bait item ids it goes for. */
    baits: string[];
    icon: string;
    description: string;
    /** Fishing XP for landing one. */
    xp: number;
};

/** A rod's fishing numbers: see `Rod` in `#geo/models`. */
export type RodStats = { power: number; line: number; maxRarity: Rarity; maxTier: GeoQualityTier | null; stretch?: number };
/** The rod a cast uses: the equipped rod item's name and numbers. */
export type RodDef = RodStats & { name: string };

/** The fishing cards whose rules exist in `fishing/fishing-run.ts`. */
export const FISHING_CARD_IDS = [
    "fish.reel",
    "fish.horse",
    "fish.gaff",
    "fish.slack",
    "fish.steady",
    "fish.feather",
    "fish.read",
    "fish.tire",
    "fish.hook",
    "fish.twitch",
    "fish.patient",
] as const;
export type FishingCardId = (typeof FISHING_CARD_IDS)[number];

export const isFishingCardId = (id: string): id is FishingCardId => (FISHING_CARD_IDS as readonly string[]).includes(id);

/** The item a regular catch of this fish is. */
export const fishItemId = (fishId: string) => `fish.${fishId}`;
/** The Soulbound item a quality catch is, e.g. `fish.salmon.silver`. */
export const qualityFishItemId = (fishId: string, tier: GeoQualityTier) => `fish.${fishId}.${tier}`;
