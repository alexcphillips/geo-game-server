import type { ItemAmount } from "./models";

/**
 * Foraging's types and ids. A foraging Run is one tree: the species are
 * `data/trees/`, the axes `data/axes/`, the cards `data/cards/foraging/`, and
 * every tuning number, trait, growth and event `data/config/foraging.ts`.
 *
 * Traits, growths and events are fixed lists because their behaviour is
 * rules, not data: the config only names, describes and weights them.
 * The rules that read all this are `foraging/foraging-run.ts`.
 */

/** What an axe can play: a foraging card's `axeTag` must be one its axe has. */
export const AXE_TAGS = ["chop", "heavy", "notch", "strip", "careful", "tap"] as const;
export type AxeTag = (typeof AXE_TAGS)[number];

/** A foraging card's family: what job it does in a hand. */
export const FORAGING_FAMILIES = ["chop", "notch", "strip", "tap", "inspect", "recover", "tend"] as const;
export type ForagingFamily = (typeof FORAGING_FAMILIES)[number];

/** Rolled per tree; the species only sets the odds. */
export const TREE_TRAITS = ["rotten", "hollow", "burl", "sap-rich", "knotty", "fungus-covered", "ancient"] as const;
export type TreeTrait = (typeof TREE_TRAITS)[number];

/**
 * What can turn up on a tree, in the order they act each turn. Chopping finds
 * them, and each is on a clock: bees make honey until they swarm, grubs fatten
 * until a woodpecker eats them, it drills for a hollow, a squirrel hoards
 * fruit and runs off with it. Bracket Fungus eats bark, Heart Rot turns logs
 * to punk wood, a Glowcap opens now and then. Ivy covers one thing so nothing
 * touches it.
 */
export const TREE_GROWTHS = ["beehive", "bracket-fungus", "heart-rot", "glowcap", "grub-colony", "woodpecker", "squirrel", "ivy"] as const;
export type TreeGrowth = (typeof TREE_GROWTHS)[number];

/** The growths a loud chop stirs up, and a quiet one doesn't. */
export const TREE_ANIMALS: readonly TreeGrowth[] = ["beehive", "woodpecker", "squirrel"];

/** What ivy can be trained over. */
export const IVY_COVERS = ["canopy", "bark", "bracket-fungus", "grub-colony"] as const;
export type IvyCover = (typeof IVY_COVERS)[number];

/** Anything a foraging card can aim at. */
export const TREE_TARGETS = [...TREE_GROWTHS, "hollow", "canopy", "bark"] as const;
export type TreeTarget = (typeof TREE_TARGETS)[number];

/** Telegraphed a turn ahead; opportunities, never losses (no event takes from the haul). */
export const TREE_EVENTS = ["sap-surge", "exposed-hollow"] as const;
export type TreeEvent = (typeof TREE_EVENTS)[number];

export const TREE_SHAPES = ["round", "cone"] as const;
export type TreeShape = (typeof TREE_SHAPES)[number];

/**
 * Which of an axe's bonuses a card gets comes from the card's axe tag: chop
 * damage for chop, heavy and notch cards, strip yield for strip cards, tap
 * yield for tap cards. Careful cards and untagged cards get none.
 */
export const AXE_BONUS_TAGS = {
    chop: ["chop", "heavy", "notch"],
    strip: ["strip"],
    tap: ["tap"],
} as const satisfies Record<"chop" | "strip" | "tap", readonly AxeTag[]>;

/** What a Take step takes: a part of the tree. `layer` is whichever layer the cut has reached. */
export const TREE_PARTS = ["bark", "canopy", "layer"] as const;
export type TreePart = (typeof TREE_PARTS)[number];

/**
 * One thing a foraging card does, in order: a card's `forage.steps`. The
 * vocabulary is small on purpose; combo steps come with the build cards.
 */
export type ForageStep =
    | {
          /** Integrity damage: amount + the axe's chop bonus + perNotch × Notch, per hit. */
          act: "damage";
          amount: number;
          /** Hits, each with every bonus. Default 1. */
          hits?: number;
          /** Damage per Notch on the tree. Default config `notch.damage`; 0 = no Notch bonus. */
          perNotch?: number;
          /** Spend all Notch after the hit(s). Default false. */
          spendNotch?: boolean;
          /** Damage multiplier on a Knotty tree, e.g. 0.6. Default 1. */
          knotty?: number;
          /** If this card fells the tree: bonus Foraging Fortune at the fall per Notch it spent. */
          fortunePerNotch?: number;
      }
    /** Add Notch, up to config `notch.max`. */
    | { act: "notch"; amount: number }
    /**
     * Take some of a part. Bark and the canopy are finite; the layer is the
     * exposed one (bark, sapwood, or heartwood; punk wood on a Rotten tree).
     * Strip cards add the axe's strip bonus.
     */
    | { act: "take"; part: TreePart; amount: number; /** Multiplier on a Knotty tree. Default 1. */ knotty?: number }
    /** Free the Burl, once, if the tree has one and the cut is past the bark. */
    | { act: "freeBurl" }
    /** Tap the tree: resin each turn's end until the pool runs dry. Once per tree. */
    | { act: "tap" }
    /** Calm the bees for `turns` turns after this one: harvesting the hive costs no extra Fatigue. */
    | { act: "smoke"; turns: number }
    /**
     * Harvest the targeted growth, or an open hollow. Wildlife cards only.
     * `share` (0–1) takes that much and leaves the rest living; default all,
     * which ends it. Ivy and hollows always go whole.
     */
    | { act: "harvest"; share?: number }
    /** Slather the fungus with `cost` honey, from the beehive on the tree if it holds enough, else from this Run's haul: harvesting it then rolls for something rarer. */
    | { act: "honey"; cost: number }
    /** Train the ivy over something else (`IVY_COVERS`). */
    | { act: "wrap" }
    /** Knock `grubs` grubs out of the bark, starting a colony if there's none. */
    | { act: "rattle"; grubs: number }
    /** Everything living on the tree takes `turns` extra turns. */
    | { act: "watch"; turns: number }
    /** Reveal hidden traits and the resin left. */
    | { act: "inspect" };

/** An axe's foraging numbers: see `Axe` in `#geo/models`. */
export type AxeStats = { tags: AxeTag[]; chop: number; strip: number; tap: number };

/** A foraging card's Run rules: see `Card.forage` in `#geo/models`. */
export type ForagingCardDef = {
    id: string;
    family: ForagingFamily;
    fatigue: number;
    axeTag: AxeTag | null;
    oncePerRun: boolean;
    wildlife: boolean;
    /** How loud it is: 0 finds no animals, config `find.loud` or more finds mostly animals and scares off a woodpecker. Only Chop-family cards make noise. */
    noise: number;
    steps: ForageStep[];
};

/** A tree species, as the Run reads it. */
export type TreeDef = {
    id: string;
    name: string;
    description: string;
    role: string;
    weight: number;
    integrity: number;
    layers: { sapwood: number; heartwood: number };
    logs: ItemAmount;
    bark: ItemAmount;
    branches: ItemAmount;
    canopy: ItemAmount;
    resin: number;
    sapwood: string;
    heartwood: string;
    traitWeights: Partial<Record<TreeTrait, number>>;
    growthWeights: Partial<Record<TreeGrowth, number>>;
    xp: number;
    art: { shape: TreeShape; trunk: string; mark: string; leaf: string; fruit: string };
};
