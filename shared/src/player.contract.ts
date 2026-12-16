import type { GeoPlayer } from "./auth.contract";
import type { GeoEquipmentSlot, GeoItemStat, GeoRarity } from "./content.contract";
import type { GeoPoint } from "./distance";
import type { GeoPetState, GeoPetUpgrade } from "./pet.contract";
import type { GeoLunchboxSlot } from "./run.contract";
import type { GeoLoadoutActivity, GeoWardrobe } from "./wardrobe.contract";

/** One owned copy (or stack) of an item. */
export type GeoInventoryEntry = {
    id: string;
    itemId: string;
    quantity: number;
    /** Cards only; 0 = faded. */
    chargesLeft: number | null;
    /** Weapons and armor: its reforge id (`GeoReforgeView`), or null. */
    reforge: string | null;
    /** Pets: its level, held item and what it gives; null for anything else. */
    pet: GeoPetState | null;
    obtainedAt: string;
};

/** The player's museum. */
export type GeoMuseum = {
    /** Every item id ever put on display: logged for good. */
    logged: string[];
    /** The pieces stored there now, one per item id, as they went in. */
    displayed: GeoInventoryEntry[];
};

/** `GET /geo/me`: everything the app needs on launch. */
export type GeoMeResponse = {
    player: GeoPlayer;
    inventory: GeoInventoryEntry[];
    /** Slot → inventory entry id. */
    equipment: Partial<Record<GeoEquipmentSlot, string>>;
    talismanBag: GeoTalismanBag;
    /** Skill → inventory entry ids, in hand order. */
    hands: Record<string, string[]>;
    /** Skill → total XP. */
    skillXp: Record<string, number>;
    savedHands: GeoSavedHand[];
    lunchbox: GeoLunchbox;
    bait: GeoBait;
    supplies: GeoSupplyPack;
    /** The camp meal in effect, or null. */
    meal: GeoMeal | null;
    health: GeoHealth;
    /** null until the player sets one. */
    camp: GeoCamp | null;
    /** The active pet's inventory id, or null. */
    activePet: string | null;
    /** The pet left with Kat, or null. */
    petUpgrade: GeoPetUpgrade | null;
    /** The quality fish filleted at the Angler, by item id (`fish.salmon.silver`): one entry per fish and tier. */
    fishLog: string[];
    /** The museum: gear logged for good, and the pieces on display now. */
    museum: GeoMuseum;
    /** Coins to take a held item off a pet, by the held item's rarity. */
    heldItemRemovalCost: Record<GeoRarity, number>;
    /** Every stat the player has now, for the character's Stats tab. */
    stats: GeoStatLine[];
    wardrobe: GeoWardrobe;
};

export type GeoStatGroup = "combat" | "fishing" | "farming" | "foraging" | "mining";

/**
 * One stat's total, summed the way the server's rules read it, and where it
 * comes from: base first, then each source that changes it, e.g.
 * Base +0, Equipment +10, Talismans +3, Pet +1.
 */
export type GeoStatLine = {
    id: string;
    group: GeoStatGroup;
    label: string;
    /** What the stat does, in a sentence. */
    description: string;
    /** The total as shown: "12", "7%", "×0.75". */
    value: string;
    sources: GeoItemStat[];
};

/**
 * The player's health between fights. It carries from one fight to the next
 * and doesn't regenerate: only lunchbox food (in a fight, or between fights
 * with `POST /geo/me/lunchbox/:slot/eat`) refills it. There is no resting.
 * Fleeing keeps the damage taken.
 * Losing a fight leaves GEO_DEFEAT_HEALTH_FRACTION of max. Dungeon Runs are
 * fought at full health and leave this as it was.
 */
export type GeoHealth = {
    current: number;
    /** From the player's gear right now; `current` is never above it. */
    max: number;
};

/** What's left of max health after losing a fight: rounded up, at least 1. */
export const GEO_DEFEAT_HEALTH_FRACTION = 0.1;

/**
 * Where the player restocks: the lunchbox, bait and supply slots can only be packed
 * within GEO_CAMP_RADIUS_METRES of it. It never expires: it stays until the
 * player sets a new one.
 * Stored rounded (GEO_CAMP_DECIMALS), never as the exact point given.
 */
export type GeoCamp = {
    position: GeoPoint;
    /** When it was last set; it can be moved again from `movableAt`. */
    setAt: string;
    movableAt: string;
};

/** Camp is stored to this many decimal places: about 11 m, so it moves at most ~8 m. */
export const GEO_CAMP_DECIMALS = 4;

/** How close counts as at camp. Covers the rounding with room for GPS drift. PLACEHOLDER. */
export const GEO_CAMP_RADIUS_METRES = 75;

/** Days before a camp can be moved again. */
export const GEO_CAMP_MOVE_DAYS = 2;

/** `PUT /geo/me/camp`: camp becomes (about) here. */
export type GeoSetCampRequest = {
    position: GeoPoint;
};

/**
 * `POST /geo/me/bank/deposit` and `/withdraw`: moves whole coins between the
 * purse and the bank. Only at camp, and not mid-Run, so coins can't be saved
 * from a fight that's going badly. Replies with `GeoMeResponse`.
 */
export type GeoBankRequest = {
    amount: number;
    position: GeoPoint;
};

/**
 * Food packed for Runs: each slot holds a stack of one food, and no food is in
 * two slots. Packed food has left the inventory (it can't be sold or crafted)
 * until it's unpacked or eaten. Can't change mid-Run. Only packed food can be
 * eaten, in a fight or between fights; between fights only its effect on
 * health counts (harm stops at 1 HP), not its buffs or statuses.
 */
export type GeoLunchbox = {
    /** Slots unlocked: starts at 1, up to GEO_LUNCHBOX_MAX_SLOTS. */
    slots: number;
    contents: GeoLunchboxSlot[];
};

/** Most lunchbox slots a player can unlock. */
export const GEO_LUNCHBOX_MAX_SLOTS = 4;

/** Most of one food a lunchbox slot holds. PLACEHOLDER. */
export const GEO_LUNCHBOX_STACK_SIZE = 10;

/**
 * `PUT /geo/me/lunchbox/:slot`: the slot now holds this many of this food.
 * Packing is restocking, so only at camp: `position` is checked against it.
 * Unpacking (DELETE) works anywhere.
 */
export type GeoPackLunchboxRequest = {
    itemId: string;
    quantity: number;
    position: GeoPoint;
};

/**
 * The camp meal in effect: its buff counts in every fight, cave trip, tree or
 * cast of its activity until none are left. Other activities neither read
 * nor spend it.
 */
export type GeoMeal = {
    itemId: string;
    /** What it's for: `combat`, or a gathering skill. */
    activity: GeoLoadoutActivity;
    /** Fights (combat), cave trips (mining), trees (foraging) or casts (fishing) left. */
    fightsLeft: number;
};

/** Fights a combat meal lasts, unless it says otherwise. Every fight opened counts, fled ones and dungeon rooms included. PLACEHOLDER. */
export const GEO_MEAL_FIGHTS = 5;

/** What one use of a meal is, by its activity, for "3 trips left". */
export const GEO_MEAL_UNITS: Record<GeoLoadoutActivity, { one: string; many: string }> = {
    combat: { one: "fight", many: "fights" },
    mining: { one: "cave trip", many: "cave trips" },
    foraging: { one: "tree", many: "trees" },
    fishing: { one: "cast", many: "casts" },
};

/** `POST /geo/me/meal`: eats one from the inventory, at camp. It replaces any meal in effect. */
export type GeoEatMealRequest = {
    itemId: string;
    position: GeoPoint;
};

/**
 * Bait packed for fishing Runs, slotted like the lunchbox: each slot holds a
 * stack of one bait, no bait is in two slots, and packed bait has left the
 * inventory until it's unpacked or used.
 */
export type GeoBait = {
    /** Slots unlocked: starts at 1, up to GEO_BAIT_MAX_SLOTS. */
    slots: number;
    contents: GeoBaitSlot[];
};

/** One bait slot: a stack of one bait. Same shape as a lunchbox slot. */
export type GeoBaitSlot = GeoLunchboxSlot;

/** Most bait slots a player can unlock. */
export const GEO_BAIT_MAX_SLOTS = 4;

/** Most of one bait a slot holds: one goes per cast, so more than food. PLACEHOLDER. */
export const GEO_BAIT_STACK_SIZE = 25;

/** `PUT /geo/me/bait/:slot`: the slot now holds this many of this bait. */
export type GeoPackBaitRequest = GeoPackLunchboxRequest;

/**
 * Supplies packed for cave Runs (lamp oil, charges, ropes, ladders), slotted
 * like bait: each slot holds a stack of one supply, no supply is in two
 * slots, and packed supplies have left the inventory until they're unpacked
 * or used. A cave Run brings all of them; dying there doesn't take them.
 */
export type GeoSupplyPack = {
    /** Slots unlocked: starts at GEO_SUPPLY_START_SLOTS, up to GEO_SUPPLY_MAX_SLOTS. */
    slots: number;
    contents: GeoSupplySlot[];
};

/** One supply slot: a stack of one supply. Same shape as a lunchbox slot. */
export type GeoSupplySlot = GeoLunchboxSlot;

/** Supply slots a new player has. PLACEHOLDER. */
export const GEO_SUPPLY_START_SLOTS = 3;

/** Most supply slots a player can unlock. */
export const GEO_SUPPLY_MAX_SLOTS = 6;

/** Most of one supply a slot holds. PLACEHOLDER. */
export const GEO_SUPPLY_STACK_SIZE = 10;

/** `PUT /geo/me/supplies/:slot`: the slot now holds this many of this supply. */
export type GeoPackSuppliesRequest = GeoPackLunchboxRequest;

/**
 * Only talismans in the bag count in a fight, and it holds one copy of each.
 * One taken out stays in the inventory, inactive. Holds `pages` ×
 * GEO_TALISMAN_BAG_PAGE_SIZE.
 */
export type GeoTalismanBag = {
    /** Starts at 1; more are bought from a vendor. */
    pages: number;
    inventoryIds: string[];
};

/** Talismans per bag page: the app's 5 × 5 grid. */
export const GEO_TALISMAN_BAG_PAGE_SIZE = 25;

/** The error when adding to a full bag; the app shows it as a toast. */
export const GEO_TALISMAN_BAG_FULL = "Your Talisman Bag is full";

/** `PUT /geo/me/equipment/:slot`. null empties the slot. */
export type GeoEquipRequest = {
    inventoryId: string | null;
};

/** `PUT /geo/me/hands/:skill`. */
export type GeoSetHandRequest = {
    inventoryIds: string[];
};

export type GeoSavedHand = {
    id: string;
    skill: string;
    name: string;
    inventoryIds: string[];
    createdAt: string;
};

/** `POST /geo/me/saved-hands`: saves the skill's current hand under a name. */
export type GeoSaveHandRequest = {
    skill: string;
    name: string;
};

/** How many cards a hand holds. Matches the app's HAND_SIZE. */
export const GEO_HAND_SIZE = 5;
