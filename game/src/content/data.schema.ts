import { z } from "zod";
import { GEO_CHEST_TIERS, GEO_FARM_GROUNDS, GEO_FARM_SIZE, GEO_FARM_WEATHERS, GEO_FISH_TIMES, GEO_FISHING_ACTIVITIES, GEO_LOADOUT_ACTIVITIES, GEO_MAX_SKILL_LEVEL, GEO_QUALITY_TIERS, GEO_WORLD_HABITAT_METRES, GEO_WORLD_HABITATS, GEO_WORLD_WATER_KINDS } from "@geo/shared";
import type { Action, Amount, Condition, EffectDef, StatModifier } from "../engine/engine.types";
import { DUNGEON_ROOM_KINDS } from "../dungeons/dungeon-map";
import { AXE_TAGS, FORAGING_FAMILIES, TREE_EVENTS, TREE_GROWTHS, TREE_PARTS, TREE_SHAPES, TREE_TRAITS } from "./foraging";
import { EXCAVATION_CAPABILITIES, EXPOSURE_KINDS, MINING_CATEGORIES, CARD_SUPPLY_KINDS, TILE_MATERIALS, TILE_PHYSICS } from "./mining";
import type * as M from "./models";

/**
 * The runtime check of every file in `geo/data/`: what the editor checks
 * through the models (`models.ts`), the loader (`data.ts`) checks again as
 * it loads, and fills in defaults. The models are what you read; these are
 * kept equal to them by the checks at the bottom, which fail to compile if
 * the two drift apart.
 *
 * Objects are strict: a misspelt key ("maxCharge") is an error, not ignored.
 * A rule that needs other files (a card that exists, a weapon tag that's
 * listed) is checked after loading, in `content/index.ts`.
 */

const id = z.string().regex(/^[a-z0-9][a-z0-9.-]*$/, "use lower-case letters, digits, dots and dashes");
/** The id of another entry; checked after loading. */
const ref = z.string().min(1);
const count = z.int().min(1);
const fraction = z.number().min(0).max(1);
const range = (lowest: number) => z.strictObject({ min: z.int().min(lowest), max: z.int().min(lowest) });

export const RARITIES = ["common", "uncommon", "rare", "epic", "legendary"] as const;
export const FISH_TRAITS = ["slippery", "linebreaker", "deepdiver", "skittish", "acrobat", "bulldog"] as const;
export const FISH_INTENTS = ["run", "thrash", "dive", "rest", "jump"] as const;
const Rarity = z.enum(RARITIES);

// ---------------------------------------------------------------------------
// Engine rules: modifiers, effects, actions, conditions

const StatModifierSchema = z.strictObject({
    stat: z.string().min(1),
    kind: z.enum(["flat", "percent"]),
    value: z.number(),
}) satisfies z.ZodType<StatModifier>;

const Who = z
    .enum(["self", "other", "actor", "target"]);

const AmountSchema: z.ZodType<Amount, Amount> = z
    .union([
        z.number(),
        z.strictObject({
            stat: z.string().optional(),
            multiplier: z.number().optional(),
            flat: z.number().optional(),
            perStack: z.boolean().optional(),
        }),
    ]);

const ConditionSchema: z.ZodType<Condition, Condition> = z.lazy(() =>
    z.discriminatedUnion("type", [
        z.strictObject({ type: z.literal("hasStatus"), who: Who, status: ref }),
        z.strictObject({ type: z.literal("lacksStatus"), who: Who, status: ref }),
        z.strictObject({ type: z.literal("healthBelow"), who: Who, fraction: fraction }),
        z.strictObject({ type: z.literal("cardHasTag"), tag: z.string() }),
        z.strictObject({ type: z.literal("foodHasTag"), tag: z.string() }),
        z.strictObject({ type: z.literal("damageElement"), element: z.string() }),
        z.strictObject({ type: z.literal("damageFromStatus"), status: z.string().optional() }),
        z.strictObject({ type: z.literal("crit") }),
        z.strictObject({ type: z.literal("not"), condition: ConditionSchema }),
        z.strictObject({ type: z.literal("any"), conditions: z.array(ConditionSchema) }),
    ]),
);

const ActionSchema = z.discriminatedUnion("type", [
    z
        .strictObject({
            type: z.literal("attack"),
            to: Who,
            amount: AmountSchema,
            hits: count.optional(),
            element: z.string().optional(),
            delivery: z.enum(["melee", "projectile"]).optional(),
        }),
    z
        .strictObject({
            type: z.literal("damage"),
            to: Who,
            amount: AmountSchema,
            element: z.string().optional(),
            ignoreDefense: z.boolean().optional(),
        }),
    z.strictObject({ type: z.literal("heal"), to: Who, amount: AmountSchema }),
    z.strictObject({ type: z.literal("guard"), to: Who, amount: AmountSchema }),
    z.strictObject({ type: z.literal("barrier"), to: Who, amount: AmountSchema }),
    z.strictObject({
        type: z.literal("applyStatus"),
        to: Who,
        status: ref,
        stacks: count.optional(),
        duration: count.optional(),
    }),
    z.strictObject({ type: z.literal("removeStatus"), from: Who, status: ref }),
    z.strictObject({ type: z.literal("cancelAction") }),
    z.strictObject({ type: z.literal("freeCharge") }),
    z
        .strictObject({ type: z.literal("modifyDamage"), add: z.number().optional(), multiply: z.number().optional() }),
]) satisfies z.ZodType<Action>;

const EffectSchema = z.strictObject({
    id: z.string().min(1),
    trigger: z.strictObject({
        event: z.enum([
            "battleStart",
            "turnStart",
            "beforeAction",
            "cardPlayed",
            "foodEaten",
            "attacked",
            "beforeDamage",
            "damageTaken",
            "attackFinished",
            "turnEnd",
            "defeated",
        ]),
        as: z.enum(["actor", "target", "any"]).optional(),
    }),
    conditions: z.array(ConditionSchema).optional(),
    chance: fraction.optional(),
    actions: z.array(ActionSchema),
}) satisfies z.ZodType<EffectDef>;

const ItemStat = z.strictObject({ label: z.string(), value: z.string() });
const ItemAmount = z.strictObject({ itemId: ref, quantity: count });

// ---------------------------------------------------------------------------
// Items

/** Fields every item file has, for the app to draw it. */
const itemBase = {
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    rarity: Rarity,
    description: z.string(),
    stats: z.array(ItemStat).optional(),
    effectText: z.array(z.string()).optional(),
    sellValue: z
        .int()
        .min(0)
        .optional(),
};

const gearRules = {
    modifiers: z.array(StatModifierSchema).optional(),
    effects: z.array(EffectSchema).optional(),
};

const equipmentRules = {
    ...gearRules,
    unlocksCards: z.array(ref).optional(),
    skills: z
        .array(z.strictObject({ skill: z.string().min(1), level: count }))
        .optional(),
};

/** A card: its rules and the item you own, in one file. The item's id is `card.<id>`. */
const multiplier = z.number().min(0);
const ForageStepSchema = z.discriminatedUnion("act", [
    z.strictObject({
        act: z.literal("damage"),
        amount: z.number().min(0),
        hits: count.optional(),
        perNotch: z.number().min(0).optional(),
        spendNotch: z.boolean().optional(),
        knotty: multiplier.optional(),
        fortunePerNotch: z.number().min(0).optional(),
    }),
    z.strictObject({ act: z.literal("notch"), amount: count }),
    z.strictObject({ act: z.literal("take"), part: z.enum(TREE_PARTS), amount: count, knotty: multiplier.optional() }),
    z.strictObject({ act: z.literal("freeBurl") }),
    z.strictObject({ act: z.literal("tap") }),
    z.strictObject({ act: z.literal("smoke"), turns: count }),
    z.strictObject({ act: z.literal("harvest"), share: fraction.optional() }),
    z.strictObject({ act: z.literal("honey"), cost: count }),
    z.strictObject({ act: z.literal("wrap") }),
    z.strictObject({ act: z.literal("rattle"), grubs: count }),
    z.strictObject({ act: z.literal("watch"), turns: count }),
    z.strictObject({ act: z.literal("inspect") }),
]);

const MiningFootprintSchema = z.discriminatedUnion("shape", [
    z.strictObject({ shape: z.literal("self") }),
    z.strictObject({ shape: z.literal("tile"), range: count }),
    z.strictObject({ shape: z.literal("tunnel"), length: count, width: count }),
    z.strictObject({ shape: z.literal("radius"), radius: count, range: z.int().min(0) }),
    z.strictObject({ shape: z.literal("column"), length: count, range: z.int().min(0) }),
]);

const CardFile = z.strictObject({
    ...itemBase,
    skill: z.string().min(1),
    maxCharges: count,
    cooldown: z.int().min(1).optional(),
    targets: z.enum(["enemy", "self"]),
    tags: z.array(z.string()).optional(),
    requiresWeapon: z
        .array(z.string())
        .optional(),
    requiresOffHand: z.array(z.string()).optional(),
    playableIf: z.array(ConditionSchema).optional(),
    actions: z.array(ActionSchema).default([]),
    effects: z.array(EffectSchema).optional(),
    finesse: z.enum(["raises", "lowers"]).optional(),
    forage: z
        .strictObject({
            family: z.enum(FORAGING_FAMILIES),
            fatigue: z.int(),
            axeTag: z.enum(AXE_TAGS).optional(),
            oncePerRun: z.boolean().default(false),
            wildlife: z.boolean().default(false),
            noise: z.int().min(0).optional(),
            steps: z.array(ForageStepSchema).default([]),
        })
        .optional(),
    mine: z
        .strictObject({
            category: z.enum(MINING_CATEGORIES),
            light: z.int().min(0),
            footprint: MiningFootprintSchema,
            dig: z.enum(EXCAVATION_CAPABILITIES).optional(),
            uses: z.enum(CARD_SUPPLY_KINDS).optional(),
            reveal: z
                .discriminatedUnion("what", [
                    z.strictObject({ what: z.literal("all") }),
                    z.strictObject({ what: z.literal("open") }),
                    z.strictObject({ what: z.literal("vein"), tiles: z.int().min(1) }),
                ])
                .optional(),
            only: z.literal("ore").optional(),
            fortune: z.int().min(1).optional(),
            leaves: z.literal("rubble").optional(),
            ease: z.int().min(1).optional(),
        })
        .optional(),
});

const WeaponFile = z.strictObject({
    ...itemBase,
    ...equipmentRules,
    weapon: z.strictObject({
        type: z.string().min(1),
        style: z.string().min(1),
    }),
});

const ArmorFile = z.strictObject({
    ...itemBase,
    ...equipmentRules,
    slot: z.enum(["offHand", "head", "chest", "hands", "legs", "feet", "shoulders", "cloak", "belt"]),
    offHand: z.strictObject({ type: z.string().min(1) }).optional(),
});

const RingFile = z.strictObject({ ...itemBase, ...equipmentRules });

const AmuletFile = z.strictObject({ ...itemBase, ...equipmentRules });

const RodFile = z.strictObject({
    ...itemBase,
    ...equipmentRules,
    rod: z.strictObject({
        power: z.int().min(0),
        line: count,
        maxRarity: Rarity,
        maxTier: z.enum(GEO_QUALITY_TIERS).nullable(),
        stretch: fraction.optional(),
    }),
});

const AxeFile = z.strictObject({
    ...itemBase,
    ...equipmentRules,
    axe: z.strictObject({
        tags: z.array(z.enum(AXE_TAGS)).min(1),
        chop: z.int().min(0).default(0),
        strip: z.int().min(0).default(0),
        tap: z.int().min(0).default(0),
    }),
});

const PickaxeFile = z.strictObject({
    ...itemBase,
    ...equipmentRules,
    pickaxe: z.strictObject({ tier: count }),
});

const TalismanFile = z.strictObject({ ...itemBase, ...gearRules });

const MaterialFile = z.strictObject({
    ...itemBase,
    skill: z.string().min(1),
    stackSize: count.default(999),
    compact: z
        .strictObject({ ratio: z.int().min(2) })
        .optional(),
    weight: z.number().positive().default(1),
});

const FoodFile = z.strictObject({
    ...itemBase,
    stackSize: count.default(99),
    heal: z.int().min(1).optional(),
    quick: z.boolean().optional(),
    meal: z.strictObject({ ...gearRules, activity: z.enum(GEO_LOADOUT_ACTIVITIES).optional(), lasts: count.optional() }).optional(),
    tags: z.array(z.string()).optional(),
    actions: z.array(ActionSchema).default([]),
    effects: z.array(EffectSchema).optional(),
});

const BaitFile = z.strictObject({
    ...itemBase,
    stackSize: count.default(99),
    scent: z.int().min(0),
    chum: z.boolean().optional(),
});

const SupplyFile = z.strictObject({
    ...itemBase,
    stackSize: count.default(99),
    supply: z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("fuel"), light: count }),
        z.strictObject({ kind: z.literal("charge"), capability: z.enum(EXCAVATION_CAPABILITIES), noise: z.int().min(0) }),
        z.strictObject({ kind: z.enum(["rope", "ladder", "rail", "lift", "platform"]), length: count }),
        z.strictObject({ kind: z.literal("torch") }),
    ]),
    skills: z
        .array(z.strictObject({ skill: z.string().min(1), level: count }))
        .optional(),
});

const MiscFile = z.strictObject({
    ...itemBase,
    kind: z.enum(["misc", "consumable"]).default("misc"),
    stackSize: count.default(99),
});

const PetStatSchema = z.strictObject({
    stat: z.string().min(1),
    kind: z.enum(["flat", "percent"]).default("flat"),
    perLevel: z.union([z.number(), z.partialRecord(Rarity, z.number())]),
});

const PetUpgradeSchema = z.strictObject({
    coins: z.int().min(0),
    items: z.array(ItemAmount).default([]),
    hours: z.number().min(0),
});

const PetFile = z.strictObject({
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    image: z.string().min(1),
    description: z.string(),
    skill: z.string().min(1),
    rarities: z
        .array(Rarity)
        .min(1)
        .refine((list) => list.every((rarity, i) => i === 0 || RARITIES.indexOf(rarity) > RARITIES.indexOf(list[i - 1]!)), {
            message: "list rarities once each, lowest first",
        }),
    stats: z.array(PetStatSchema),
    abilities: z.array(
        z.strictObject({
            id: z.string().min(1),
            name: z.string().min(1),
            from: Rarity,
            description: z.string(),
            modifiers: z.array(PetStatSchema).default([]),
        }),
    ),
    sellValue: z.partialRecord(Rarity, z.int().min(0)).optional(),
    upgrades: z.partialRecord(Rarity, PetUpgradeSchema).optional(),
});

const PetItemFile = z.strictObject({
    ...itemBase,
    modifiers: z.array(StatModifierSchema).optional(),
    xpBoost: z.strictObject({ multiplier: z.number().positive(), skill: z.string().min(1).optional() }).optional(),
    stackSize: count.default(64),
});

// ---------------------------------------------------------------------------
// Everything else

const FishFile = z.strictObject({
    id,
    name: z.string().min(1),
    rarity: Rarity,
    icon: z.string().min(1),
    description: z.string(),
    stamina: z.int().min(1),
    strength: z.number().positive(),
    distance: z.int().min(1),
    moves: z.record(z.enum(FISH_INTENTS), z.number().min(0)),
    traits: z.array(z.enum(FISH_TRAITS)).default([]),
    times: z.array(z.enum(GEO_FISH_TIMES)).default([]),
    weather: z.array(z.enum(GEO_FARM_WEATHERS)).default([]),
    baits: z.array(id).default([]),
    xp: z.int().min(0),
});

const layerShares = z.strictObject({ sapwood: fraction, heartwood: fraction });
const colour = z.string().regex(/^#[0-9a-f]{6}$/i, "a colour like #6b4a33");

const TreeFile = z.strictObject({
    id,
    name: z.string().min(1),
    description: z.string(),
    role: z.string().min(1),
    weight: z.number().positive(),
    integrity: count,
    layers: layerShares.optional(),
    logs: ItemAmount,
    bark: ItemAmount,
    branches: ItemAmount,
    canopy: ItemAmount,
    resin: z.int().min(0),
    sapwood: ref,
    heartwood: ref,
    traitWeights: z.partialRecord(z.enum(TREE_TRAITS), z.number().min(0)).default({}),
    growthWeights: z.partialRecord(z.enum(TREE_GROWTHS), z.number().min(0)).default({}),
    xp: z.int().min(0),
    art: z.strictObject({ shape: z.enum(TREE_SHAPES), trunk: colour, mark: colour, leaf: colour, fruit: colour }),
});

/** One pool of a chest: `rolls` weighted picks from `entries`. */
const ChestPoolSchema = z.strictObject({
    rolls: range(0),
    entries: z.array(z.strictObject({ itemId: ref, weight: z.number().positive(), quantity: range(1) })),
});

const CaveFile = z.strictObject({
    id,
    name: z.string().min(1),
    description: z.string(),
    role: z.string().min(1),
    exposure: z.enum(EXPOSURE_KINDS),
    bands: z
        .array(
            z.strictObject({
                name: z.string().min(1),
                fromDepth: z.int().min(0),
                exposure: z.number().min(0).default(0),
                deposits: z
                    .array(z.strictObject({ itemId: ref, weight: z.number().positive(), quantity: range(1), xp: z.int().min(0), tier: z.int().min(1).default(1), regrowHours: z.number().positive().optional() }))
                    .min(1),
                finds: z.array(z.strictObject({ itemId: ref, chance: fraction, opens: z.array(ChestPoolSchema).min(1) })).default([]),
                ore: fraction.default(0.04),
                loose: fraction.default(0),
                water: fraction.default(0),
            }),
        )
        .min(1),
    entrance: ref,
    setPieces: z.array(z.strictObject({ id: ref, weight: z.number().positive(), fromDepth: z.int().min(0) })).default([]),
    depthChests: z.array(z.strictObject({ depth: z.int().min(1), pools: z.array(ChestPoolSchema).min(1) })).default([]),
});

const SetPieceFile = z.strictObject({
    id,
    name: z.string().min(1),
    map: z.string().min(1),
    mirror: z.boolean().default(true),
});

const CropFile = z.strictObject({
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    seed: ref,
    produce: ref,
    stages: count,
    yield: range(1),
    seedsBack: range(0),
    xp: z.int().min(0),
});

const FarmEventFile = z.strictObject({
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    description: z.string(),
    weight: z.number().min(0),
    effect: z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("pest-swarm"), count }),
        z.strictObject({ kind: z.literal("blood-moon"), pestBoost: z.number().min(1) }),
        z.strictObject({ kind: z.literal("bumper-harvest"), bonus: count }),
        z.strictObject({ kind: z.literal("merchant"), count, stock: z.array(z.strictObject({ itemId: ref, price: z.int().min(0) })).min(1) }),
        z.strictObject({ kind: z.literal("meteor-shower"), mutationBoost: z.number().min(1), dropChance: fraction, itemId: ref }),
    ]),
});

const StructureFile = z.strictObject({
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    description: z.string(),
    stats: z.array(ItemStat).optional(),
    cost: z.array(ItemAmount),
    size: z.strictObject({ width: z.int().min(1).max(GEO_FARM_SIZE), height: z.int().min(1).max(GEO_FARM_SIZE) }).optional(),
    requiredLevel: z.int().min(0).max(GEO_MAX_SKILL_LEVEL).optional(),
    effect: z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("jukebox"), boost: z.number().min(1) }),
        z.strictObject({ kind: z.literal("cage") }),
        z.strictObject({ kind: z.literal("beehive"), boost: z.number().min(1), swarmChance: fraction }),
        z.strictObject({ kind: z.literal("compost"), capacity: count, itemId: ref }),
        z.strictObject({ kind: z.literal("pond") }),
        z.strictObject({ kind: z.literal("greenhouse") }),
        z.strictObject({ kind: z.literal("reactor"), radius: count, growth: count, wasteChance: fraction }),
        z.strictObject({ kind: z.literal("portal"), wave: count, pests: z.array(ref).min(1) }),
        z.strictObject({ kind: z.literal("shrine") }),
        z.strictObject({ kind: z.literal("well"), radius: count }),
    ]),
});

const MutationFile = z.strictObject({
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    description: z.string(),
    produce: ref,
    stages: count,
    yield: range(1),
    xp: z.int().min(0),
    recipe: z.strictObject({
        parents: z.array(z.strictObject({ cropId: ref, count })).min(1),
        weather: z.enum(GEO_FARM_WEATHERS).optional(),
        event: ref.optional(),
        pest: ref.optional(),
        structure: ref.optional(),
        blessing: ref.optional(),
        ground: z.enum(GEO_FARM_GROUNDS).optional(),
    }),
    chance: fraction,
    research: z.strictObject({ coins: z.int().min(0), xp: z.int().min(0) }),
});

const PestFile = z.strictObject({
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    description: z.string(),
    likes: z.array(ref),
    behaviour: z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("eat"), reach: count }),
        z.strictObject({ kind: z.literal("sap") }),
        z.strictObject({ kind: z.literal("breed"), every: count }),
    ]),
    weight: z.number().min(0),
    hp: count.optional(),
    drops: z.array(z.strictObject({ itemId: ref, chance: fraction, quantity: range(1) })),
    xp: z.int().min(0),
    bounty: z.int().min(0).optional(),
});

const ChestTier = z.enum(GEO_CHEST_TIERS);

const EnemyFile = z.strictObject({
    id,
    name: z.string().min(1),
    sprite: z.string().min(1),
    tier: z.int().min(1),
    stats: z.record(z.string(), z.number()),
    barrier: z.int().min(1).optional(),
    moves: z
        .array(
            z.strictObject({
                id: z.string().min(1),
                name: z.string().min(1),
                weight: z.number().min(0),
                actions: z.array(ActionSchema),
                next: z.string().min(1).optional(),
            }),
        )
        .min(1),
    effects: z.array(EffectSchema).optional(),
    loot: z.array(z.strictObject({ itemId: ref, chance: fraction, quantity: range(1) })).default([]),
    chests: z
        .strictObject({
            chance: fraction,
            offers: z.array(
                z.strictObject({
                    tier: ChestTier,
                    chance: fraction,
                    pools: z.array(ChestPoolSchema),
                }),
            ),
        })
        .optional(),
    leavesAfterWinning: z.boolean().optional(),
    coins: range(0).optional(),
    xp: z.int().min(0),
    habitats: z
        .array(
            z.strictObject({
                near: z.enum(GEO_WORLD_HABITATS),
                weight: z.number().positive(),
                waters: z.array(z.enum(GEO_WORLD_WATER_KINDS)).min(1).optional(),
            }),
        )
        .optional(),
});

const StatusFile = z.strictObject({
    id,
    name: z.string().min(1),
    duration: count.optional(),
    maxStacks: count,
    modifiers: z.array(StatModifierSchema).optional(),
    effects: z.array(EffectSchema).optional(),
});

const RecipeFile = z.strictObject({
    id,
    inputs: z.array(ItemAmount).min(1),
    output: ItemAmount,
    skills: z
        .array(z.strictObject({ skill: z.string().min(1), level: count }))
        .optional(),
    station: z.enum(["cooking"]).optional(),
    xp: z.strictObject({ skill: z.string().min(1), amount: count }).optional(),
});

const VendorFile = z.strictObject({
    id,
    name: z.string().min(1),
    icon: z.string().min(1),
    description: z.string(),
    sells: z.array(
        z.strictObject({
            itemId: ref,
            price: count,
            stock: z.null().default(null),
            tab: z.string().min(1).optional(),
        }),
    ),
    reforge: z.strictObject({ cost: z.record(Rarity, count) }).optional(),
    petUpgrades: z.boolean().optional(),
    fish: z.boolean().optional(),
    museum: z.boolean().optional(),
});

const ReforgeFile = z.strictObject({
    id,
    name: z.string().min(1),
    appliesTo: z.array(z.enum(["weapon", "armor"])).min(1),
    modifiers: z.record(Rarity, z.array(StatModifierSchema).min(1)),
});

const MayorFile = z.strictObject({
    id,
    name: z.string().min(1),
    perks: z.array(
        z.strictObject({
            id: z.string().min(1),
            name: z.string().min(1),
            description: z.string(),
            icon: z.string().min(1),
            modifiers: z.array(StatModifierSchema),
        }),
    ),
});

const QuestFile = z.strictObject({
    id,
    title: z.string().min(1),
    giver: z.string().min(1).optional(),
    after: z.array(ref).optional(),
    unlocksTier: z.int().min(2).optional(),
    objectives: z
        .array(
            z.discriminatedUnion("type", [
                z.strictObject({ id: z.string().min(1), type: z.literal("kill"), enemy: ref, count }),
                z.strictObject({ id: z.string().min(1), type: z.literal("dungeon"), dungeon: ref, count }),
                z.strictObject({ id: z.string().min(1), type: z.literal("craft"), recipe: ref, count }),
                z.strictObject({ id: z.string().min(1), type: z.literal("camp"), count: z.literal(1) }),
                z.strictObject({ id: z.string().min(1), type: z.literal("deposit"), count }),
            ]),
        )
        .min(1),
    rewards: z.strictObject({
        coins: count.optional(),
        items: z.array(ItemAmount).optional(),
    }),
});

const SlayerFile = z.strictObject({
    id,
    name: z.string().min(1),
    tiers: z
        .array(
            z.strictObject({
                targets: z.array(ref).min(1),
                kills: count,
                boss: ref,
                cost: count,
                level: count,
                xp: count,
            }),
        )
        .min(1),
});

const DungeonRoomSchema = z.strictObject({
    kind: z.enum(DUNGEON_ROOM_KINDS),
    name: z.string().min(1).optional(),
    style: ref.optional(),
    lock: ref.optional(),
});
const DungeonRoomRefSchema = z.union([z.string().min(1), DungeonRoomSchema]);

const DungeonFile = z.strictObject({
    id,
    name: z.string().min(1),
    description: z.string(),
    boss: ref,
    bossModifiers: z.array(StatModifierSchema).optional(),
    requiredLevel: z.int().min(0).max(GEO_MAX_SKILL_LEVEL),
    maxPlayers: z.int().min(1).max(8),
    stars: z.int().min(0).optional(),
    minibosses: z.int().min(0).default(0),
    encounterEnemies: z.array(ref).default([]),
    starEnemies: z.array(ref).default([]),
    minibossEnemies: z.array(ref).default([]),
    chestScores: z
        .strictObject({ gold: z.int().min(0).max(100).default(40), ruby: z.int().min(0).max(100).default(70), void: z.int().min(0).max(100).default(90) })
        .default({ gold: 40, ruby: 70, void: 90 }),
    roomLoot: z.array(ChestPoolSchema).default([]),
    chests: z.partialRecord(ChestTier, z.array(ChestPoolSchema)).default({}),
    penalties: z
        .strictObject({ failedPuzzle: z.int().min(0).max(100).default(20), death: z.int().min(0).max(100).default(15) })
        .default({ failedPuzzle: 20, death: 15 }),
    roomStyle: ref.optional(),
    rooms: z.record(id, DungeonRoomSchema).default({}),
    pool: z
        .array(z.strictObject({ room: DungeonRoomRefSchema, weight: z.number().positive().default(1), max: count.optional() }))
        .default([]),
});

const DungeonLayoutFile = z.strictObject({
    id,
    dungeon: ref,
    map: z.string().min(1),
    rooms: z.record(z.string().regex(/^[A-Za-z]$/, "one letter: digits are slots"), DungeonRoomRefSchema),
    place: z
        .array(z.strictObject({ room: DungeonRoomRefSchema, at: z.array(z.int().min(0).max(9)).min(1), chance: fraction.default(1) }))
        .default([]),
    roomStyle: ref.optional(),
    mirror: z.boolean().default(true),
});

const RoomStyleFile = z.strictObject({
    id,
    corner: z.enum(["round", "chamfer", "circle"]),
    radius: z.number().min(0).default(8),
    rough: z.number().min(0).default(0),
    wall: z.number().positive().default(3),
    inset: z.number().min(0).default(4),
    tone: z.enum(["stone", "moss", "ember", "bone", "void"]),
});

/**
 * Each folder of `data/` and what its files hold: one entry per file, named
 * by its id. Subfolders are for you to sort things; they mean nothing.
 */
export const DATA_FOLDERS = {
    cards: CardFile,
    weapons: WeaponFile,
    armor: ArmorFile,
    rings: RingFile,
    amulets: AmuletFile,
    rods: RodFile,
    axes: AxeFile,
    pickaxes: PickaxeFile,
    talismans: TalismanFile,
    materials: MaterialFile,
    food: FoodFile,
    bait: BaitFile,
    supplies: SupplyFile,
    misc: MiscFile,
    pets: PetFile,
    "pet-items": PetItemFile,
    fish: FishFile,
    trees: TreeFile,
    caves: CaveFile,
    "set-pieces": SetPieceFile,
    crops: CropFile,
    pests: PestFile,
    mutations: MutationFile,
    structures: StructureFile,
    "farm-events": FarmEventFile,
    enemies: EnemyFile,
    statuses: StatusFile,
    recipes: RecipeFile,
    vendors: VendorFile,
    reforges: ReforgeFile,
    mayors: MayorFile,
    dungeons: DungeonFile,
    "dungeon-layouts": DungeonLayoutFile,
    "room-styles": RoomStyleFile,
    quests: QuestFile,
    slayer: SlayerFile,
} as const;

// ---------------------------------------------------------------------------
// config/: one file each, for tuning numbers that aren't a list of things

const byRarity = <T extends z.ZodType>(value: T) => z.record(Rarity, value);

const FishingConfig = z.strictObject({
    baseOdds: z.strictObject({
        eelChance: fraction,
        baitSaveChance: fraction,
        seaCreatureChance: fraction,
    }),
    rarityWeight: byRarity(z.number().min(0)),
    rarityDifficulty: byRarity(z.number().positive()),
    rarityPower: byRarity(z.int().min(0)),
    scentBoost: z.number().min(0),
    activityBoost: z.record(z.enum(GEO_FISHING_ACTIVITIES), z.number().min(1)),
    likedBait: z.number().min(1),
    timesOfDay: z.record(z.enum(GEO_FISH_TIMES), z.int().min(0).max(23)),
    parTurns: byRarity(count),
    sellValue: byRarity(z.int().min(0)),
    fillet: z.record(
        z.enum(GEO_QUALITY_TIERS),
        z.strictObject({ min: count, max: count }).refine(({ min, max }) => min <= max, "min can't be over max"),
    ),
    tuning: z.strictObject({
        zoneLow: fraction,
        zoneHigh: fraction,
        tierThresholds: z.record(z.enum(GEO_QUALITY_TIERS), z.number().positive()),
        maxTurns: count,
    }),
    seaCreatures: z.array(z.strictObject({ enemyId: id, weight: z.number().positive() })),
});

const FarmingConfig = z.strictObject({
    turnHours: z.number().positive(),
    maxTurnsAway: count,
    startSize: count,
    unlockCost: z.strictObject({ first: z.int().min(0), step: z.int().min(0), compost: z.int().min(0), compostFrom: z.int().min(0), itemId: ref }),
    rotChances: z.array(fraction).min(1),
    mutationRamp: fraction,
    waste: z.strictObject({ spreadChance: fraction, mutationBoost: z.number().min(1), pestChance: fraction, pest: ref }),
    shrine: z.strictObject({
        halfValue: z.number().positive(),
        curseShare: fraction,
        blessings: z
            .array(
                z.strictObject({
                    id: z.enum(["growth", "plenty", "mutation", "pests"]),
                    name: z.string().min(1),
                    description: z.string(),
                    turns: count,
                    weight: z.number().min(0),
                    curse: z.boolean(),
                }),
            )
            .min(1),
    }),
    pests: z.strictObject({ fromTurn: z.int().min(0), chancePerCrop: fraction, maxChance: fraction, max: z.int().min(0) }),
    pollinateBoost: z.number().min(1),
    events: z.strictObject({ fromTurn: z.int().min(0), chance: fraction }),
    orders: z.strictObject({ perWeek: z.int().min(0), value: range(1), rewardMultiplier: z.number().min(1), depositShare: fraction }),
    contests: z.strictObject({ prizes: z.array(z.int().min(0)), participation: z.int().min(0) }),
    pesthunter: z.strictObject({ shop: z.array(z.strictObject({ itemId: ref, price: count })) }),
    globalEvents: z.array(z.strictObject({ eventId: ref, days: z.int().min(1).max(7), weight: z.number().min(0) })),
    weatherWeights: z.record(z.enum(GEO_FARM_WEATHERS), z.number().min(0)),
});

const PlayerConfig = z.strictObject({
    baseStats: z.record(z.string(), z.number()),
});

const SpawnsConfig = z.strictObject({
    reachMetres: z.number().positive(),
    maxSpawnMetres: z.number().positive(),
    minSpawnMetres: z.number().min(0),
    outOfReachSeconds: z.number().positive(),
    respawnAfterWinSeconds: z.number().min(0),
    countWeights: z.array(z.number().min(0)).min(1),
    windowMinutes: z.number().positive(),
    spawnGapSeconds: z.number().min(0),
    lifetimeMinutes: z.strictObject({ min: z.number().positive(), max: z.number().positive() }),
    tierUnlockLevels: z.array(z.int().min(1)).min(1),
    lowerTierWeights: z.array(z.number().positive()).min(1),
    questTargetWeight: z.number().positive(),
    enemies: z.array(z.strictObject({ enemyId: ref, weight: z.number().positive() })).min(1),
    habitats: z.record(
        z.enum(GEO_WORLD_HABITATS),
        z.strictObject({ influenceMetres: z.number().positive().max(GEO_WORLD_HABITAT_METRES), weight: z.number().min(0) }),
    ),
});

const StarterKitConfig = z.strictObject({
    items: z.array(ItemAmount),
    loadouts: z
        .array(
            z.strictObject({
                name: z.string().min(1).max(20),
                autoFor: z.enum(GEO_LOADOUT_ACTIVITIES).optional(),
                equip: z.partialRecord(z.enum(["mainHand", "offHand", "head", "chest", "hands", "legs", "feet", "shoulders", "cloak", "belt", "amulet", "ring"]), ref),
            }),
        )
        .min(1),
    handSkills: z.array(z.string()),
    lunchbox: z.array(ItemAmount),
    bait: z.array(ItemAmount),
    supplies: z.array(ItemAmount),
});

const ForagingConfig = z.strictObject({
    fatigue: count,
    notch: z.strictObject({ max: count, damage: z.number().min(0) }),
    strippedBark: z.strictObject({ below: z.int().min(0), bonus: z.number().min(0) }),
    tap: z.strictObject({ perTurn: count }),
    sapSurge: z.strictObject({ turns: count, multiplier }),
    rotten: z.strictObject({ damage: multiplier, integrity: multiplier, eventChance: fraction }),
    ancient: z.strictObject({ integrity: multiplier }),
    sapRich: z.strictObject({ resin: multiplier, tap: count }),
    fungus: z.strictObject({ growth: z.int().min(0), coveredGrowth: z.int().min(0) }),
    canopyMax: z.number().min(1),
    find: z.strictObject({ max: count, loud: count, animals: multiplier, deeper: z.strictObject({ sapwood: z.int().min(0), heartwood: z.int().min(0) }) }),
    hive: z.strictObject({ honey: count, fruit: z.int().min(0) }),
    grubs: z.strictObject({ growth: z.int().min(0), woodpeckerAfter: count }),
    woodpecker: z.strictObject({ eats: count, drillTurns: count }),
    squirrelTurns: count,
    heartRot: z.strictObject({ damage: z.number().min(0) }),
    glowcap: z.strictObject({ every: count, open: count }),
    stash: z.strictObject({ per: count, pools: z.array(ChestPoolSchema).min(1) }),
    honied: z.strictObject({ per: count, pools: z.array(ChestPoolSchema).min(1) }),
    hollowLoot: z.array(ChestPoolSchema).min(1),
    items: z.strictObject({ resin: ref, punkWood: ref, burl: ItemAmount }),
    layers: layerShares,
    savedTreeHours: z.number().positive(),
    xp: z.record(z.string(), z.int().min(0)),
    secondTraitChance: fraction,
    eventChance: fraction,
    traits: z.record(
        z.enum(TREE_TRAITS),
        z.strictObject({
            name: z.string().min(1),
            description: z.string(),
            visible: z.boolean(),
            clue: z.string(),
            weight: z.number().min(0),
            drops: z.array(z.strictObject({ itemId: ref, chance: fraction })).default([]),
        }),
    ),
    growths: z.record(
        z.enum(TREE_GROWTHS),
        z.strictObject({
            name: z.string().min(1),
            description: z.string(),
            itemId: ref.optional(),
            quantity: z.int().min(0),
            max: count,
            harvestFatigue: z.int().min(0).default(0),
            weight: z.number().min(0),
        }),
    ),
    events: z.record(z.enum(TREE_EVENTS), z.strictObject({ name: z.string().min(1), warning: z.string(), description: z.string() })),
});

const MiningConfig = z.strictObject({
    tiles: z.record(
        z.enum(TILE_MATERIALS),
        z.strictObject({ name: z.string().min(1), solid: z.boolean(), loose: z.boolean().default(false), unbreakable: z.boolean().default(false), physics: z.enum(TILE_PHYSICS) }),
    ),
    capabilities: z.record(
        z.enum(EXCAVATION_CAPABILITIES),
        z.strictObject({ name: z.string().min(1), description: z.string(), breaks: z.int().min(0), spares: z.boolean().default(false) }),
    ),
    exposure: z.record(z.enum(EXPOSURE_KINDS), z.strictObject({ name: z.string().min(1), description: z.string() })),
    generation: z.strictObject({
        chunkSize: z.int().min(8),
        caverns: z.strictObject({ scale: z.number().positive(), share: fraction, clearRadius: z.number().min(0), fadeTiles: z.number().min(0) }),
        tunnels: z.strictObject({ scale: z.number().positive(), share: fraction }),
        patches: z.strictObject({ ore: z.number().positive(), loose: z.number().positive(), water: z.number().positive() }),
        setPieceChance: fraction,
    }),
    run: z.strictObject({
        startLight: count,
        light: z.strictObject({ move: z.int().min(0), build: z.int().min(0) }),
        ride: z.strictObject({ maxTiles: count }),
        fall: z.strictObject({ safeTiles: z.int().min(0), damagePerTile: z.int().min(0) }),
        pathSearchTiles: count,
        walkUp: z.strictObject({ tiles: count }),
        view: z.strictObject({ width: count, height: count }).refine((view) => view.width % 2 === 1 && view.height % 2 === 1, "view width and height must be odd"),
        lamp: z.strictObject({ radius: count }),
        torch: z.strictObject({ radius: count }),
        physics: z.strictObject({ reach: count, maxUnsettled: count, hit: z.int().min(0) }),
        exposure: z.strictObject({ max: count, recover: z.int().min(0), inGas: z.int().min(0), hpAtMax: z.int().min(0) }),
        dark: z.strictObject({ hpPerTile: z.int().min(0) }),
        pack: z.strictObject({ capacity: z.number().positive() }),
        regrowHours: z.number().positive(),
    }),
});

const WardrobeConfig = z
    .strictObject({
        startingSlots: z.int().min(1),
        maxSlots: z.int().min(1),
        slotCost: z.strictObject({ first: z.int().min(0), step: z.int().min(0) }),
    })
    .refine((config) => config.maxSlots >= config.startingSlots, "maxSlots must be at least startingSlots");

const ElectionsConfig = z.strictObject({
    firstMayor: ref,
    candidates: count,
    minHours: z.number().min(0),
});

const CurationConfig = z.strictObject({
    xp: byRarity(z.int().min(0)),
    milestones: z
        .array(z.strictObject({ logged: count, offers: z.array(z.strictObject({ tier: ChestTier, chance: fraction, pools: z.array(ChestPoolSchema) })).min(1) }))
        .min(1),
});

const EconomyConfig = z.strictObject({
    placeholderSellValue: byRarity(z.int().min(0)),
});

const WeaponsConfig = z.strictObject({
    types: z.array(z.string().min(1)),
    styles: z.array(z.string().min(1)),
    offHandTypes: z.array(z.string().min(1)),
    unarmed: z.strictObject({
        type: z.string().min(1),
        style: z.string().min(1),
        modifiers: z.array(StatModifierSchema),
    }),
});

const PetsConfig = z.strictObject({
    maxLevel: z.int().min(1),
    xpCurve: z.strictObject({ base: z.number().positive(), rarityMultiplier: byRarity(z.number().positive()) }),
    otherSkillShare: fraction,
    skillMultiplier: z.record(z.string(), z.number().positive()),
    upgrades: z.partialRecord(Rarity, PetUpgradeSchema),
    upgradeDiscountPerLevel: fraction,
    heldItemRemovalCost: byRarity(z.int().min(0)),
});

const ChestTiersConfig = z.strictObject({
    tiers: z.array(z.strictObject({ id: ChestTier, name: z.string().min(1), cost: z.int().min(0) })),
});

const RiftConfig = z.strictObject({
    walkMetres: z.number().positive(),
    openHours: z.number().positive(),
    nearMetres: z.number().positive(),
});

/** `data/config/<file>.ts`, each required. */
export const CONFIG_FILES = {
    fishing: FishingConfig,
    foraging: ForagingConfig,
    mining: MiningConfig,
    farming: FarmingConfig,
    player: PlayerConfig,
    spawns: SpawnsConfig,
    "starter-kit": StarterKitConfig,
    elections: ElectionsConfig,
    economy: EconomyConfig,
    curation: CurationConfig,
    weapons: WeaponsConfig,
    "chest-tiers": ChestTiersConfig,
    pets: PetsConfig,
    wardrobe: WardrobeConfig,
    rift: RiftConfig,
} as const;

export type DataFolder = keyof typeof DATA_FOLDERS;
export type ConfigFile = keyof typeof CONFIG_FILES;

/** What the loader hands over: every folder's entries, checked, with defaults filled in. */
export type GameData = { [F in DataFolder]: z.output<(typeof DATA_FOLDERS)[F]>[] } & {
    config: { [C in ConfigFile]: z.output<(typeof CONFIG_FILES)[C]> };
};

// ---------------------------------------------------------------------------
// Each schema accepts exactly its model: a field added to one and not the
// other fails `npm run typecheck` here.

type Assignable<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
/** Each assignable to the other, with the same fields: an optional field added to only one counts. */
type Same<A, B> = Assignable<A, B> extends true ? Assignable<keyof A, keyof B> : false;
const folderModels: { [K in DataFolder]: Same<z.input<(typeof DATA_FOLDERS)[K]>, ModelOf[K]> } = {
    cards: true,
    weapons: true,
    armor: true,
    rings: true,
    amulets: true,
    rods: true,
    axes: true,
    pickaxes: true,
    talismans: true,
    materials: true,
    food: true,
    bait: true,
    supplies: true,
    misc: true,
    pets: true,
    "pet-items": true,
    fish: true,
    trees: true,
    caves: true,
    "set-pieces": true,
    crops: true,
    pests: true,
    mutations: true,
    structures: true,
    "farm-events": true,
    enemies: true,
    statuses: true,
    recipes: true,
    vendors: true,
    reforges: true,
    mayors: true,
    dungeons: true,
    "dungeon-layouts": true,
    "room-styles": true,
    quests: true,
    slayer: true,
};
const configModels: { [K in ConfigFile]: Same<z.input<(typeof CONFIG_FILES)[K]>, ConfigModelOf[K]> } = {
    fishing: true,
    foraging: true,
    mining: true,
    farming: true,
    player: true,
    spawns: true,
    "starter-kit": true,
    elections: true,
    economy: true,
    curation: true,
    weapons: true,
    "chest-tiers": true,
    pets: true,
    wardrobe: true,
    rift: true,
};
void folderModels;
void configModels;

/** Each folder's model. */
export type ModelOf = {
    cards: M.Card;
    weapons: M.Weapon;
    armor: M.Armor;
    rings: M.Ring;
    amulets: M.Amulet;
    rods: M.Rod;
    axes: M.Axe;
    pickaxes: M.Pickaxe;
    talismans: M.Talisman;
    materials: M.Material;
    food: M.Food;
    bait: M.Bait;
    supplies: M.Supply;
    misc: M.MiscItem;
    pets: M.Pet;
    "pet-items": M.PetItem;
    fish: M.Fish;
    trees: M.TreeSpecies;
    caves: M.CaveType;
    "set-pieces": M.SetPiece;
    crops: M.Crop;
    pests: M.Pest;
    mutations: M.Mutation;
    structures: M.Structure;
    "farm-events": M.FarmEvent;
    enemies: M.Enemy;
    statuses: M.Status;
    recipes: M.Recipe;
    vendors: M.Vendor;
    reforges: M.Reforge;
    mayors: M.Mayor;
    dungeons: M.Dungeon;
    "dungeon-layouts": M.DungeonLayout;
    "room-styles": M.RoomStyle;
    quests: M.Quest;
    slayer: M.SlayerLine;
};

/** Each config file's model. */
export type ConfigModelOf = {
    fishing: M.FishingConfig;
    foraging: M.ForagingConfig;
    mining: M.MiningConfig;
    farming: M.FarmingConfig;
    player: M.PlayerConfig;
    spawns: M.SpawnsConfig;
    "starter-kit": M.StarterKitConfig;
    elections: M.ElectionsConfig;
    economy: M.EconomyConfig;
    curation: M.CurationConfig;
    weapons: M.WeaponsConfig;
    "chest-tiers": M.ChestTiersConfig;
    pets: M.PetsConfig;
    wardrobe: M.WardrobeConfig;
    rift: M.RiftConfig;
};
