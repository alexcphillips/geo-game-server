import type { GeoItemAmount } from "./crafting.contract";
import type { GeoHandCard } from "./run.contract";

/**
 * Foraging Runs: one tree at a foraging place. The tree is rolled first and
 * saved for the player at that place (24 h, or until it falls), so they see
 * it before picking a hand. Chopping finds things on it (a hive, fungus,
 * grubs, a squirrel…), each on a clock: they act every turn, then go. Each card lowers its Integrity or takes something
 * off it; at 0 it falls and gives its logs. Walking away keeps the haul and
 * leaves the tree as the work left it for next time. The server runs every
 * step; the app shows what it says.
 */

/** How far the cut has got, from the Integrity left. */
export type GeoTreeLayer = "bark" | "sapwood" | "heartwood";

export type GeoTreeTraitView = {
    id: string;
    name: string;
    description: string;
    /** What gives it away on the tree, e.g. "Resin leaking down the bark". Empty for hidden traits. */
    clue: string;
};

export type GeoTreeGrowthView = {
    id: string;
    name: string;
    description: string;
    /** What it holds now: honey in the hive, grubs, the fungus's size, fruit stashed, holes drilled. */
    amount: number;
    /** The most it can hold. */
    max: number;
    /** What it does next turn if it's left alone, e.g. "Eats 1 bark, grows 1". */
    next: string;
    /** Nothing it can do next turn. */
    idle: boolean;
    /** Turns until the next thing worth knowing about it (it leaves, opens, or something comes for it); 1 is next turn. Null with nothing coming. */
    clock: number | null;
    /** The Glowcap, open this turn. */
    open: boolean;
    /** Under the ivy: nothing on the tree can touch it, and nor can the player. */
    covered: boolean;
    /** The fungus, slathered in honey. */
    honied: boolean;
};

/** A telegraphed event: warned this turn, it lands at the end of the next. */
export type GeoTreeEventView = { id: string; name: string; warning: string; description: string };

/** What the SVG tree is drawn from. */
export type GeoTreeArt = { shape: "round" | "cone"; trunk: string; mark: string; leaf: string; fruit: string };

/** The tree as it stands: what the pre-Run menu and the Run screen both draw. */
export type GeoTreeView = {
    speciesId: string;
    name: string;
    description: string;
    art: GeoTreeArt;
    /** Visible traits, and hidden ones once a Knock on Wood has found them. */
    traits: GeoTreeTraitView[];
    /** Growths still on the tree. */
    growths: GeoTreeGrowthView[];
    integrity: number;
    maxIntegrity: number;
    layer: GeoTreeLayer;
    bark: number;
    canopy: number;
    /** What grows in the canopy. */
    fruit: { itemId: string; name: string };
    /** What the ivy covers: `canopy`, `bark` or a growth's id. Null without ivy. */
    ivyOn: string | null;
    /** Logs the fall would give, and those Heart Rot has turned to punk wood. */
    logs: number;
    rotted: number;
    /** Names of what a chop is likeliest to find on this species. */
    likely: string[];
};

/** `POST /geo/foraging/tree`: the tree at a place, rolled and saved the first time it's looked at. */
export type GeoForagingTreeView = {
    placeId: string;
    tree: GeoTreeView;
    /** Set when a Run walked away from it: what it was left at. A new Run picks up from here, refilling nothing. */
    progress: { fatigue: number; maxFatigue: number; turn: number } | null;
    /** When this tree goes and a new one grows in its place. */
    expiresAt: string;
    /** A Run open on this tree: resume it rather than starting one. */
    runId: string | null;
};

export type GeoForagingOutcome = {
    /**
     * felled: it fell (logs and the felling XP). walked: the tree waits as the work left it.
     * spent: ended out of Fatigue, so a new tree grows in its place. The haul
     * is kept every time.
     */
    kind: "felled" | "walked" | "spent";
    turns: number;
    /** Everything the Run gave, now in the inventory. */
    haul: GeoItemAmount[];
    xp: number;
    /** What was still on the tree when the Run ended. */
    lost: GeoItemAmount[];
    reason: string;
};

/**
 * A hand card, with why it can't be played now (grey it out), or null.
 * `targets`: what it can aim at (a growth's id, `hollow`, `canopy` or `bark`);
 * send one as the play's `target`. Empty for a card that isn't aimed.
 */
export type GeoForagingHandCard = GeoHandCard & {
    /** Fatigue it costs; negative gives some back. */
    fatigue: number;
    blocked: string | null;
    targets: string[];
};

export type GeoForagingRunView = {
    id: string;
    placeId: string;
    tree: GeoTreeView;
    fatigue: number;
    maxFatigue: number;
    turn: number;
    notch: number;
    /** Resin left in the tree: only once a Knock on Wood has shown it, else null. */
    resin: number | null;
    /** Resin a turn while tapped; null until tapped. */
    tapYield: number | null;
    /** Hollow trees: closed until the cut reaches the Sapwood, then open until taken. Null on other trees. */
    hollow: "closed" | "open" | "taken" | null;
    /** Warned this turn; each lands at the end of the next. */
    warnings: GeoTreeEventView[];
    /** Turns of Sap Surge left. */
    surgeTurns: number;
    /** Turns the bees stay calm. */
    smoked: number;
    /** Gathered so far this Run (given at the end). */
    haul: GeoItemAmount[];
    message: string;
    /** What the last turn did, in order. */
    lastTurn: string[];
    hand: GeoForagingHandCard[];
    /** The axe the Run started with; it can't change mid-Run. */
    axe: { itemId: string; name: string };
    outcome: GeoForagingOutcome | null;
};

/** `POST /geo/foraging/tree` and `POST /geo/foraging`: the foraging place, by the id the map gives it. */
export type GeoForagingPlaceRequest = {
    placeId: string;
};

/** Longest place id the server keeps a tree under. */
export const GEO_FORAGING_PLACE_ID_MAX = 200;

/** `POST /geo/foraging/:runId/actions`: one card, or walking away. */
export type GeoForagingAction = { type: "play"; inventoryId: string; target?: string } | { type: "walkAway" };

export const GEO_FORAGING_ACTION_TYPES = ["play", "walkAway"] as const satisfies readonly GeoForagingAction["type"][];
