import type { GeoRarity } from "./content.contract";
import type { GeoQualityTier } from "./fishing.contract";

/**
 * NPC vendors. Each sells a fixed list, and every vendor buys any item with a
 * sell value above 0 that isn't Soulbound, at that sell value
 * (`GeoItemView.sellValue`) — the same number that is the item's lowest
 * Market price.
 */

export type GeoVendorOffer = {
    itemId: string;
    /** Coins per unit. */
    price: number;
    /** Units left; null is unlimited. */
    stock: number | null;
    /** The buy tab it's listed under, e.g. "Weapons"; unset = "Buy". */
    tab?: string;
};

export type GeoVendor = {
    id: string;
    name: string;
    /** A Game Icons name. */
    icon: string;
    description: string;
    /** What the player can buy here. */
    sells: GeoVendorOffer[];
    /**
     * Set when the vendor reforges: coins per reroll, by the item's rarity
     * (mayor perks included). A reroll never lands on the reforge it has.
     */
    reforgeCost?: Record<GeoRarity, number>;
    /** Set when the vendor raises pets' rarity (Kat). Each pet's price is on its `GeoPetState.upgrade`. */
    petUpgrades?: boolean;
    /**
     * Set when the vendor takes quality fish (the Angler): filleted into this
     * many of the regular fish each, rolled. Filleting logs the fish × tier
     * in the fish log the first time.
     */
    fish?: {
        fillet: Record<GeoQualityTier, { min: number; max: number }>;
    };
    /** Set when the vendor keeps the museum (the Curator): gear goes on display for Curation XP. */
    museum?: GeoMuseumRules;
};

/**
 * The museum: every piece of gear (weapons, armor, tools, rings, amulets)
 * can go on display. The first time each kind goes in it's logged for good,
 * for Curation XP by its rarity; taking it back keeps it logged. Logged
 * counts reaching a milestone give a chest selection.
 */
export type GeoMuseumRules = {
    /** Curation XP for logging a piece, by its rarity. */
    xp: Record<GeoRarity, number>;
    /** Logged counts that give a milestone chest selection, lowest first. */
    milestones: number[];
};

/** `GET /geo/vendors`. */
export type GeoVendorsResponse = {
    vendors: GeoVendor[];
};

/** `POST /geo/vendors/:vendorId/buy`. Replies with the player (`GeoMeResponse`). */
export type GeoVendorBuyRequest = {
    itemId: string;
    quantity: number;
};

/** `POST /geo/vendors/:vendorId/sell`. Replies with the player (`GeoMeResponse`). */
export type GeoVendorSellRequest = {
    inventoryId: string;
    quantity: number;
};

/** `POST /geo/vendors/:vendorId/reforge`. Replies with the player (`GeoMeResponse`); the copy keeps its id. */
export type GeoVendorReforgeRequest = {
    inventoryId: string;
};

/** `POST /geo/vendors/:vendorId/museum`: puts one owned piece of gear on display. Replies with the player (`GeoMeResponse`). */
export type GeoMuseumDonateRequest = {
    inventoryId: string;
};

/** `POST /geo/vendors/:vendorId/museum/take-back`: takes the displayed piece of this item back. Replies with the player. */
export type GeoMuseumTakeBackRequest = {
    itemId: string;
};

/**
 * `POST /geo/vendors/:vendorId/fillet`: cuts quality fish into regular ones;
 * the first time a fish × tier is filleted it's logged in `GeoMeResponse.fishLog`.
 * Replies with the player (`GeoMeResponse`).
 */
export type GeoVendorFilletRequest = {
    inventoryId: string;
    quantity: number;
};

/** Most units one buy, sell or fillet may move. */
export const GEO_VENDOR_MAX_QUANTITY = 999;
