import type { ChestLootPool } from "./content.types";
import type { Range } from "./models";

/**
 * Mining's types and ids. Mining is caving: turn-based expeditions into a
 * persistent, endless side-on tile cave, one per player per cave type. The
 * cave types are `data/caves/`, the packed supplies `data/supplies/`, the
 * cards `data/cards/mining/`, and the tile materials and excavation methods
 * `data/config/mining.ts`.
 *
 * Tile materials, capabilities and exposure kinds are fixed lists because
 * their behaviour is rules, not data: the config only names, describes and
 * tunes them. Chunk generation (`mining/cave-chunks.ts`) reads the caves,
 * set pieces and `generation`; the Run (`mining/cave-run.ts`) the cards,
 * supplies, pickaxes, tiles and `run`.
 */

/**
 * What a cave tile is made of. `air` is open space; `rock` is the plain stone
 * all around, which any tool breaks; `ore` is rock holding a deposit (what it
 * holds is rolled from the cave's depth band, and the deposit's `tier` is
 * how tough it is); `bedrock` never breaks, and is what lies above the
 * cave's top. A `platform` is open
 * space with planks across its top: a floor for the tile above it, built
 * from a Platform kit (a rope or ladder can hang through it).
 */
export const TILE_MATERIALS = ["air", "rock", "bedrock", "rubble", "sand", "water", "gas", "ice", "ore", "platform"] as const;
export type TileMaterial = (typeof TILE_MATERIALS)[number];

/**
 * How a tile moves in the physics tick after every card play: `still` never
 * moves, `falls` drops into open space below (rubble, sand), `flows` runs down
 * and floods low spaces (water), `rises` and `sinks` spread through open space
 * up or down (gases).
 */
export const TILE_PHYSICS = ["still", "falls", "flows", "rises", "sinks"] as const;
export type TilePhysics = (typeof TILE_PHYSICS)[number];

/**
 * Ways to break a tile, weakest first. `clear` is bare hands: loose debris
 * only. Every other method breaks any rock, and ore up to its `breaks` tier
 * (the deposit's toughness): `pick` needs a pickaxe in the main hand and
 * breaks ore up to its tier; `demolition` and `precision` come from the
 * charge a card uses up.
 */
export const EXCAVATION_CAPABILITIES = ["clear", "pick", "demolition", "precision", "resonant"] as const;
export type ExcavationCapability = (typeof EXCAVATION_CAPABILITIES)[number];

/** A pickaxe's numbers: see `Pickaxe` in `#geo/models`. */
export type PickaxeStats = { tier: number };

/** What a cave wears you down with, ticked after every card play. Each cave type has one. */
export const EXPOSURE_KINDS = ["heat", "cold", "gas"] as const;
export type ExposureKind = (typeof EXPOSURE_KINDS)[number];

/** Supplies packed at camp, like the lunchbox, and used up in a cave. */
export const SUPPLY_KINDS = ["fuel", "charge", "rope", "ladder", "rail", "lift", "platform", "torch"] as const;
export type SupplyKind = (typeof SUPPLY_KINDS)[number];

/** Supplies a mining card uses up (`Card.mine.uses`). */
export const CARD_SUPPLY_KINDS = ["fuel", "charge"] as const;
export type CardSupplyKind = (typeof CARD_SUPPLY_KINDS)[number];

/** Supplies laid with the Build action, never a card, and left in the cave. Platforms are laid as tiles; the rest are fixtures. */
export const BUILD_KINDS = ["rope", "ladder", "rail", "lift", "platform", "torch"] as const;
export type BuildKind = (typeof BUILD_KINDS)[number];

/** What can be left in a cave tile, beside its material: climbing gear, transport, or a torch (which holds nobody up). */
export type FixtureKind = Exclude<BuildKind, "platform">;

/** Transport: built, then ridden from one end of its line to another in an instant, for nothing. */
export const TRANSPORT_KINDS = ["rail", "lift"] as const;
export type TransportKind = (typeof TRANSPORT_KINDS)[number];

/** A mining card's job against the cave's systems. Categories overlap; this is the main one, for sorting. */
export const MINING_CATEGORIES = ["info", "traversal", "resource", "hazard"] as const;
export type MiningCategory = (typeof MINING_CATEGORIES)[number];

/**
 * The tiles a mining card acts on, counted in tiles from the player:
 * - `self`: no target.
 * - `tile`: one tile within `range`.
 * - `tunnel`: `length` tiles straight out from the player in the direction
 *   picked, `width` wide.
 * - `radius`: every tile within `radius` of a centre picked within `range`.
 * - `column`: `length` tiles straight down from a tile picked within `range`.
 */
export type MiningFootprint =
    | { shape: "self" }
    | { shape: "tile"; range: number }
    | { shape: "tunnel"; length: number; width: number }
    | { shape: "radius"; radius: number; range: number }
    | { shape: "column"; length: number; range: number };
export const FOOTPRINT_SHAPES = ["self", "tile", "tunnel", "radius", "column"] as const satisfies readonly MiningFootprint["shape"][];

/**
 * What a card shows the player in its footprint, through rock:
 * - `all`: every tile, and what any ore holds.
 * - `open`: open space only (caverns, tunnels, water, gas), not the rock.
 * - `vein`: aimed at ore the player can see or a glint, the ore joined to it
 *   (across or down), up to `tiles`, and what it holds.
 */
export type MiningReveal = { what: "all" } | { what: "open" } | { what: "vein"; tiles: number };
export const REVEAL_KINDS = ["all", "open", "vein"] as const satisfies readonly MiningReveal["what"][];

/** A mining card's Run rules: see `Card.mine` in `#geo/models`. */
export type MiningCardDef = {
    id: string;
    category: MiningCategory;
    /** Lamp light it burns to play. */
    light: number;
    footprint: MiningFootprint;
    /** Breaks the footprint's tiles with this capability, if it has it. */
    dig: ExcavationCapability | null;
    /** Uses one packed supply of this kind; a charge's capability does the digging. */
    uses: CardSupplyKind | null;
    /** What it shows the player, if anything. */
    reveal: MiningReveal | null;
    /** Digs only ore, leaving the rock around it. */
    only: "ore" | null;
    /** Mining Fortune added for the ore this play mines (0 = none). */
    fortune: number;
    /** What the tiles it breaks become: open space, or rubble that falls. */
    leaves: "air" | "rubble";
    /** Exposure it takes off after the play's tick (0 = none). */
    ease: number;
};

/**
 * One possible deposit in an ore tile, weighted against the band's others.
 * Which one a tile holds is fixed by the cave's seed; how much it gives is
 * rolled from `quantity` when it's mined, with Mining Fortune, and the tile
 * gives `xp` Mining XP. `tier` is how tough it is: only a method that
 * breaks that tier (a pickaxe of that tier or better, or a strong enough
 * charge) takes it. Taken, it regrows in place after `regrowHours` (default
 * `run.regrowHours`).
 */
export type DepositEntry = { itemId: string; weight: number; quantity: Range; xp: number; tier: number; regrowHours?: number };

/**
 * A special find: a `chance` with every ore tile mined in the band. It rides
 * in the pack unopened and opens on `opens` when the player walks out; lost
 * if they die. The find itself is never given.
 */
export type FindEntry = { itemId: string; chance: number; opens: ChestLootPool[] };

/** What the rock in a band is made of, as shares (0–1). See `CaveBand` in `#geo/models`. */
export type BandMix = {
    /** Share of rock that's ore. */
    ore: number;
    /** Share of rock that's loose (rubble or sand), which falls into open space below it. */
    loose: number;
    /** Share of open floor tiles (open space over rock) that hold a puddle. */
    water: number;
};

/** A stretch of a cave by depth: from `fromDepth` tiles down until the next band. */
export type CaveBandDef = BandMix & {
    name: string;
    fromDepth: number;
    /** Exposure gained each card play while in this band. 0 = safe. */
    exposure: number;
    /** What an ore tile here holds. */
    deposits: DepositEntry[];
    /** What mining ore here may also turn up. */
    finds: FindEntry[];
};

/**
 * The characters a set piece's map is drawn with. `?` keeps whatever the
 * noise put there; `@` is open space where the player starts (the entrance
 * piece only, on its top line), with a ladder in it to stand on; `H` is open
 * space with a ladder in it.
 */
export const SET_PIECE_LEGEND = {
    "?": "keep",
    "@": "start",
    H: "ladder",
    ".": "air",
    "#": "rock",
    B: "bedrock",
    r: "rubble",
    s: "sand",
    "~": "water",
    "=": "platform",
    g: "gas",
    i: "ice",
    o: "ore",
} as const satisfies Record<string, TileMaterial | "keep" | "start" | "ladder">;

/** A hand-drawn pocket, parsed: what it stamps over the noise, row by row. */
export type SetPieceDef = {
    id: string;
    name: string;
    width: number;
    height: number;
    /** Row-major, `width × height`; null keeps the noise's tile (and marks a character not in the legend: the content check reports it). */
    tiles: (TileMaterial | null)[];
    /** Ladders drawn in it (`H`), by the same index as `tiles`. */
    ladders: number[];
    /** Where the `@` is, if it has one. */
    start: { x: number; y: number } | null;
    /** Whether a cave may flip it left to right. */
    mirror: boolean;
    /** The map's lines as written, trimmed, for the content check. */
    rows: string[];
};

/** A cave type, as the Run reads it. */
export type CaveDef = {
    id: string;
    name: string;
    description: string;
    role: string;
    exposure: ExposureKind;
    /** Shallowest first; the first starts at depth 0. */
    bands: CaveBandDef[];
    /** The set piece stamped at the top of the cave, its `@` at (0, 0). */
    entrance: string;
    /** Set pieces a chunk may hold, weighted, each from a depth down. */
    setPieces: { id: string; weight: number; fromDepth: number }[];
    /** A chest the first time a Run reaches each depth, shallowest first; opened by walking out. */
    depthChests: { depth: number; pools: ChestLootPool[] }[];
};

/** A supply's numbers, by kind: see `Supply` in `#geo/models`. */
export type SupplyStats =
    | { kind: "fuel"; light: number }
    | { kind: "charge"; capability: ExcavationCapability; noise: number }
    | { kind: "rope"; length: number }
    | { kind: "ladder"; length: number }
    | { kind: TransportKind; length: number }
    | { kind: "platform"; length: number }
    | { kind: "torch" };
