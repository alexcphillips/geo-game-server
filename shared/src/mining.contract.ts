import type { GeoItemAmount } from "./crafting.contract";

/**
 * Mining Runs: expeditions into the player's own cave, one per cave type,
 * side-on and tile by tile. The player taps a tile and walks there; the lamp
 * burns light with every tile and lights the way; what it has lit, or a
 * card has revealed, stays known. A card play is a turn: it digs, reveals
 * or refuels; so is a Build, laying a rope, ladder, rail or lift, or setting a torch. Then the cave's physics (falling rubble, flowing water) and
 * exposure tick. Mined ore goes into the pack, by weight up to its capacity,
 * and may turn up a special find (an Uncut Geode) carried unopened. The
 * only way out is on foot, at the entrance: walking out keeps the haul and
 * opens the finds. Reaching certain depths the first time gives a chest,
 * opened by walking out too; die and it's back there next Run. Out of light the player can still walk known tiles, at HP
 * a tile (none in a torch's light); at max exposure every play costs HP. At 0 HP, or with the Run left
 * alone too long, they die: the haul, the finds and the purse are lost, the
 * XP kept. The server runs every step; the app shows what it says.
 *
 * Coordinates: x runs left to right through 0 at the entrance, y is depth in
 * tiles, 0 at the top. The entrance tile is (0, 0).
 */

export const GEO_MINING_ACTION_TYPES = ["move", "play", "drop", "build", "leave", "give-up"] as const;

/** Cave supplies, by what they do. Cards use up `fuel` and `charge`; `rope`, `ladder`, `rail`, `lift`, `platform` and `torch` are laid with a Build. */
export type GeoSupplyKind = "fuel" | "charge" | "rope" | "ladder" | "rail" | "lift" | "platform" | "torch";

/**
 * What can be left in a cave tile: climbing gear, transport, or a torch. A
 * torch holds nobody up; it lights `torch.radius` round it like the lamp.
 */
export type GeoFixtureKind = "rope" | "ladder" | "rail" | "lift" | "torch";

/**
 * What a Build lays: a fixture, or a platform. A platform is a tile (`=` in
 * the window): a floor for the tile above it, dropped through on purpose,
 * climbed up through only on a rope or ladder hung through it.
 */
export type GeoBuildKind = GeoFixtureKind | "platform";

/**
 * POST /geo/mining/:runId/actions. Leave works only on the entrance tile. A move is to a known tile the player can
 * stand on; the server finds the way over known tiles. A play is a card from the hand, aimed at a
 * tile (none for a `self` card), walking up to it first when it's out of
 * reach: a short way over explored tiles, with no fall that hurts. With no way over, it's
 * refused and nothing is spent. Then `path` is the walk and `play` the card. With
 * `supplyId` picking which supply when more than one kind would do. A drop
 * throws haul away (then finds, the latest first) to make room; it's free.
 * A build lays a packed supply (`supplyId`) aimed at `target`, a tile next
 * to the player: a rope or ladder hangs from it straight down; a rail runs
 * from the player toward it, left or right along the floor (a step up or
 * down at a time); a lift runs from the player straight up or down; a
 * torch is set in the tile aimed at, or one of the player's own (open, dry,
 * with rock beside, under or over it). It's a turn, like a play, and costs
 * light. They all stay. A move rides rails and
 * lifts: from one end of a line to another, instantly and free, even with
 * the lamp out (the server's route takes the ride when it's cheaper).
 * Give up ends the Run anywhere, as a death: haul, finds and purse lost,
 * Mining XP kept.
 */
export type GeoMiningAction =
    | { type: "move"; x: number; y: number }
    | { type: "play"; inventoryId: string; target?: GeoCavePoint; supplyId?: string }
    | { type: "drop"; itemId: string; quantity: number }
    | { type: "build"; supplyId: string; target: GeoCavePoint }
    | { type: "leave" }
    | { type: "give-up" };

/** The most a coordinate in a move can be, either way. */
export const GEO_MINING_COORD_MAX = 1_000_000;

export type GeoCavePoint = { x: number; y: number };

/**
 * The tiles the player knows around them, a string per row from (x, y) at
 * the top left, a character per tile in the set-piece legend: `.` open, `#`
 * rock, `B` bedrock, `r` rubble, `s` sand, `~` water, `g` gas, `i` ice, `o`
 * ore, `=` a platform, and a space for a tile not yet known.
 * Known tiles are shown as they are now. The lamp lights tiles within
 * `lamp.radius` of the player, and each torch within `torch.radius` of it;
 * known tiles outside both are remembered.
 */
export type GeoCaveWindow = {
    x: number;
    y: number;
    rows: string[];
    /** Ropes, ladders, rails, lifts and torches on known tiles. */
    fixtures: (GeoCavePoint & { kind: GeoFixtureKind })[];
    /** Ore buried in the rock near the lamp or a torch: there's ore there, nothing more. */
    glints: GeoCavePoint[];
    /** What each known ore tile holds (how much is rolled when it's mined). */
    ores: (GeoCavePoint & { itemId: string; name: string })[];
};

export type GeoCaveRunOutcome = {
    /** walked: left on foot at the entrance (`left`). died: at 0 HP (`knocked-out`), the Run left alone too long (`abandoned`), or given up (`gave-up`). */
    kind: "walked" | "died";
    reason: "left" | "knocked-out" | "abandoned" | "gave-up";
    /** Walked out: the ore brought out, already in the inventory. Empty after dying. */
    haul: GeoItemAmount[];
    /** Walked out: each find opened, and what it gave (in the inventory too), for the post-Run menu. Empty after dying. */
    opened: { itemId: string; items: GeoItemAmount[] }[];
    /** Died: the haul and finds that were carried, all lost. */
    lost: GeoItemAmount[];
    /** Walked out: each depth chest opened, and what it gave (in the inventory too). Empty after dying. */
    chests: { depth: number; items: GeoItemAmount[] }[];
    /** Died: the depths of the chests left behind. They're there again next Run. */
    lostChests: number[];
    /** Died: the coins in the purse, all lost (the bank is safe). */
    coinsLost: number;
    /** Mining XP from every ore tile mined, given however the Run ended. */
    xp: number;
};

/** What the player carries: the haul and unopened finds, by weight against the pack's capacity. */
export type GeoCavePack = {
    weight: number;
    capacity: number;
    /** Ore mined, with each one's weight. */
    haul: (GeoItemAmount & { weight: number })[];
    /** Finds carried unopened, by item, with each one's weight. */
    finds: (GeoItemAmount & { weight: number })[];
    /** Depth chests found this Run, by the depth they're from: weightless, opened by walking out. */
    chests: number[];
};

/** The tiles a mining card acts on, counted from the player (ranges: across or down, whichever is more). */
export type GeoMiningFootprint =
    | { shape: "self" }
    | { shape: "tile"; range: number }
    | { shape: "tunnel"; length: number; width: number }
    | { shape: "radius"; radius: number; range: number }
    | { shape: "column"; length: number; range: number };

export type GeoMiningHandCard = {
    inventoryId: string;
    /** The card's item, for drawing it like the inventory does. */
    itemId: string;
    cardId: string;
    name: string;
    chargesLeft: number;
    /** Light it burns to play. */
    light: number;
    footprint: GeoMiningFootprint;
    /** What it breaks with: a capability id, or null (a charge card digs with its charge's). */
    dig: string | null;
    /** The supply kind it uses up, if any. */
    uses: "fuel" | "charge" | null;
};

/** What the last card play or Build did, for the app to animate. */
export type GeoCardPlay = {
    /** Null for a Build. */
    cardId: string | null;
    /** Tiles broken, and the legend character each was. */
    dug: (GeoCavePoint & { tile: string })[];
    /** Ore mined, and what each gave (with Mining Fortune). */
    mined: (GeoCavePoint & GeoItemAmount)[];
    /** Special finds turned up, by item id. */
    found: string[];
    /** Ore left in the rock: no room in the pack. */
    leftForRoom: GeoCavePoint[];
    /** Ropes or ladders hung, rails or a lift built, planks laid, or a torch set. */
    placed: (GeoCavePoint & { kind: GeoBuildKind })[];
    /** The supply used up, if any. */
    used: string | null;
    /** The legend character the dug tiles became: open space, or rubble a collapse brought down (it may have fallen since: see moves). */
    leaves: string;
    /** Tiles the physics moved (legend characters), where the player can see either end. */
    moves: { from: GeoCavePoint; to: GeoCavePoint; tile: string }[];
    /** HP falling rubble cost. */
    hit: number;
    /** Exposure this play added; negative when it eased off. */
    exposure: number;
    /** HP exposure cost, at its max. */
    exposureHit: number;
    /** Tiles it revealed through rock (they're in the window now). */
    revealed: GeoCavePoint[];
};

export type GeoCaveRunView = {
    id: string;
    caveId: string;
    caveName: string;
    position: GeoCavePoint;
    /** The band the player is in, e.g. "Upper tunnels". */
    band: string;
    /** Lamp light left. At 0 the player can still walk tiles they know, at HP a tile, but lights nothing new and plays no card that needs light. */
    light: number;
    maxLight: number;
    /** How far the lamp lights, in tiles. */
    lamp: { radius: number };
    /** How far a torch lights, in tiles. */
    torch: { radius: number };
    /** Light a Build takes (laying a packed rope, ladder, rail, lift, platform or torch). */
    buildLight: number;
    health: { current: number; max: number };
    /** What the cave wears you down with, and how far; at max, every card play costs HP. */
    exposure: { kind: "heat" | "cold" | "gas"; name: string; current: number; max: number };
    /** The held pickaxe's tier, fixed for the Run; null without one (pick cards can't be played). */
    pickTier: number | null;
    hand: GeoMiningHandCard[];
    /** Packed supplies left (GeoSupplyPack): a play uses up fuel or a charge (`kind` matches a hand card's `uses`), a Build the rest. */
    supplies: { itemId: string; name: string; kind: GeoSupplyKind; quantity: number }[];
    /** The player's deepest point in this cave, this Run included. */
    deepest: number;
    pack: GeoCavePack;
    /** The depth of the next chest the player hasn't found yet; null when there are none left. */
    nextChestDepth: number | null;
    /** Mining XP earned so far this Run. */
    xp: number;
    window: GeoCaveWindow;
    /** The last step, for the app to animate: every tile walked through, start excluded, and the falls on the way (a play can drop the player too). Empty after starting or leaving. */
    path: GeoCavePoint[];
    falls: { from: GeoCavePoint; to: GeoCavePoint; damage: number }[];
    /** Rides on the way: from one end of a rail or lift line (`from`) to another (`to`), in an instant; `to` is in `path` as one step. */
    rides: { kind: "rail" | "lift"; from: GeoCavePoint; to: GeoCavePoint }[];
    /** The card just played, if the last step was one. */
    play: GeoCardPlay | null;
    /** Set once the Run has ended. */
    outcome: GeoCaveRunOutcome | null;
};

/** A deposit an ore tile in a band may hold, and the share of ore tiles that hold it. */
/** `tier`: how tough the ore is, the pickaxe tier (or charge) needed to take it. Rock has none: any tool breaks it. */
export type GeoCaveSurveyDeposit = { itemId: string; name: string; share: number; quantity: { min: number; max: number }; tier: number };

/** A stretch of a cave by depth, as the survey shows it. */
export type GeoCaveSurveyBand = {
    name: string;
    /** Tiles down where it starts. */
    fromDepth: number;
    /** Exposure each card play adds here; 0 is safe. */
    exposure: number;
    deposits: GeoCaveSurveyDeposit[];
    /** Special finds: each a chance with every ore tile mined here. */
    finds: { itemId: string; name: string; chance: number }[];
};

/**
 * One cave type in the mining hotspot GUI, before the hand pick: what it is,
 * and how the player left their own cave of it. Every cave type is shown;
 * nothing in it is hidden.
 */
export type GeoCaveSurvey = {
    id: string;
    name: string;
    description: string;
    /** What it's for, e.g. "Ores and general materials". */
    role: string;
    exposure: { kind: "heat" | "cold" | "gas"; name: string; max: number };
    /** Shallowest first. */
    bands: GeoCaveSurveyBand[];
    /** A chest the first time the player reaches each depth, shallowest first; `taken` once carried out alive. */
    chests: { depth: number; taken: boolean }[];
    /** Null until the player's first Run there. */
    yours: {
        deepest: number;
        /** Ore tiles they mined that have regrown, ready to mine again. */
        regrown: number;
        /** Ore tiles they mined still regrowing, and when the next is ready (ISO), if any. */
        regrowing: number;
        nextRegrowAt: string | null;
        /** Their Run open in this cave, to resume; null when there's none. */
        openRunId: string | null;
        /**
         * Their last Run here if it ended in death with nobody there (left
         * alone too long) and the app hasn't shown it yet: read it from
         * GET /geo/mining/:runId, then POST its `seen`. Null otherwise.
         */
        unseenRunId: string | null;
    } | null;
};

/** `GET /geo/mining/caves`. */
export type GeoCaveSurveyResponse = { caves: GeoCaveSurvey[] };
