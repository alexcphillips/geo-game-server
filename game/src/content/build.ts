import { GEO_MEAL_FIGHTS, GEO_MEAL_UNITS, GEO_QUALITY_TIERS, type GeoChestTier, type GeoQualityTier } from "@geo/shared";
import type { CardDef, FoodDef, StatusDef } from "../engine/engine.types";
import type { GameData } from "./data.schema";
import { parseLayoutMap, type DungeonLayoutDef, type DungeonRoomRef, type DungeonRoomSpecDef } from "../dungeons/dungeon-map";
import type { ChestTierDef, DungeonDef, EnemyDef, GameContent, ItemDef, MayorDef, PetDef, QuestDef, Rarity, RecipeDef, ReforgeDef, RoomStyleDef, SlayerLineDef, VendorDef } from "./content.types";
import { type CropDef, type FarmEventDef, type MutationDef, type PestDef, type StructureDef } from "./farming";
import { FISH_TRAIT_TEXT, fishItemId, qualityFishItemId, type FishDef } from "./fishing";
import type { ForagingCardDef, TreeDef } from "./foraging";
import { SET_PIECE_LEGEND, type CaveDef, type MiningCardDef, type SetPieceDef } from "./mining";

/**
 * Turns the loaded data files into the game's content: one item per card,
 * a compact item and recipe per `compact` material, a regular and a
 * Soulbound item per fish per quality tier, and so on. Pure: no checks
 * beyond duplicate ids (`content/index.ts` checks references).
 */

/** Item fields every kind shares, in the order the app reads them. */
function itemBase(entry: Pick<ItemDef, "id" | "name" | "icon" | "rarity" | "description" | "stats" | "effectText" | "sellValue">) {
    const { id, name, icon, rarity, description, stats, effectText, sellValue } = entry;
    return { id, name, icon, rarity, description, stats, effectText, sellValue };
}

export const compactId = (itemId: string) => `compact-${itemId}`;

/** The item for one pet at one rarity, e.g. `pet.tarantula.rare`. */
export const petItemId = (petId: string, rarity: Rarity) => `pet.${petId}.${rarity}`;

const TIER_LABELS: Record<GeoQualityTier, string> = { bronze: "Bronze", silver: "Silver", gold: "Gold", ruby: "Ruby" };
const RARITY_LABELS: Record<Rarity, string> = { common: "Common", uncommon: "Uncommon", rare: "Rare", epic: "Epic", legendary: "Legendary" };

export type BuiltContent = {
    content: GameContent;
    /** Bait ids that draw sea creatures and make the bite come sooner. */
    chumBaitIds: Set<string>;
};

function byId<T extends { id: string }>(list: T[], kind: string): Record<string, T> {
    const map: Record<string, T> = {};
    for (const entry of list) {
        if (map[entry.id]) throw new Error(`Duplicate ${kind} id "${entry.id}"`);
        map[entry.id] = entry;
    }
    return map;
}

type RoomEntry = GameData["dungeons"][number]["rooms"][string];
type RoomRefEntry = GameData["dungeon-layouts"][number]["rooms"][string];

const roomSpec = (room: RoomEntry): DungeonRoomSpecDef => ({ kind: room.kind, name: room.name ?? null, style: room.style ?? null, lock: room.lock ?? null });
const roomRef = (ref: RoomRefEntry): DungeonRoomRef => (typeof ref === "string" ? ref : roomSpec(ref));

/** Each layout with its drawing parsed; the drawing's mistakes ride along for `checkContent`. */
function buildLayouts(data: GameData): DungeonLayoutDef[] {
    return data["dungeon-layouts"].map((layout) => ({
        id: layout.id,
        dungeon: layout.dungeon,
        map: parseLayoutMap(layout.map),
        legend: Object.fromEntries(Object.entries(layout.rooms).map(([key, ref]) => [key, roomRef(ref)])),
        place: layout.place.map((rule) => ({ room: roomRef(rule.room), at: rule.at.map(String), chance: rule.chance })),
        roomStyle: layout.roomStyle ?? null,
        mirror: layout.mirror,
    }));
}

/** A set piece's drawing as tiles. Lenient: a bad character keeps the noise, and `checkContent` reports it from `rows`. */
export function parseSetPiece(id: string, name: string, map: string, mirror: boolean): SetPieceDef {
    const rows = map
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
    const width = Math.max(0, ...rows.map((row) => row.length));
    const tiles: SetPieceDef["tiles"] = [];
    const ladders: number[] = [];
    let start: SetPieceDef["start"] = null;
    rows.forEach((row, y) => {
        for (let x = 0; x < width; x++) {
            const meaning = (SET_PIECE_LEGEND as Record<string, string | undefined>)[row[x] ?? "?"];
            if (meaning === "start") start ??= { x, y };
            // The way in holds the player like the ladder down from it: walls give no grip.
            if (meaning === "ladder" || meaning === "start") ladders.push(tiles.length);
            const open = meaning === "start" || meaning === "ladder";
            tiles.push(open ? "air" : meaning === "keep" || meaning === undefined ? null : (meaning as SetPieceDef["tiles"][number]));
        }
    });
    return { id, name, width, height: rows.length, tiles, ladders, start, mirror, rows };
}

export function buildContent(data: GameData): BuiltContent {
    const cards: CardDef[] = data.cards.map((card) => ({
        id: card.id,
        name: card.name,
        skill: card.skill,
        tags: card.tags,
        targets: card.targets,
        actions: card.actions,
        effects: card.effects,
        requiresWeapon: card.requiresWeapon,
        requiresOffHand: card.requiresOffHand,
        playableIf: card.playableIf,
        cooldown: card.cooldown,
    }));

    const items: ItemDef[] = [];
    for (const card of data.cards) {
        items.push({ ...itemBase(card), id: `card.${card.id}`, kind: "card", cardId: card.id, maxCharges: card.maxCharges, finesse: card.finesse });
    }
    const gear = (entry: GameData["weapons"][number] | GameData["armor"][number] | GameData["rings"][number] | GameData["amulets"][number] | GameData["rods"][number] | GameData["axes"][number] | GameData["pickaxes"][number]) => ({
        modifiers: entry.modifiers,
        effects: entry.effects,
        unlocksCards: entry.unlocksCards,
        skills: entry.skills,
    });
    for (const weapon of data.weapons) {
        items.push({ ...itemBase(weapon), kind: "equipment", slot: "mainHand", weapon: weapon.weapon, ...gear(weapon) });
    }
    for (const armor of data.armor) {
        items.push({ ...itemBase(armor), kind: "equipment", slot: armor.slot, offHand: armor.offHand, ...gear(armor) });
    }
    for (const ring of data.rings) items.push({ ...itemBase(ring), kind: "equipment", slot: "ring", ...gear(ring) });
    for (const amulet of data.amulets) items.push({ ...itemBase(amulet), kind: "equipment", slot: "amulet", ...gear(amulet) });
    for (const rod of data.rods) {
        const rows = [
            { label: "Fishing Power", value: `+${rod.rod.power}` },
            { label: "Line", value: `${rod.rod.line}` },
            { label: "Hooks", value: `Up to ${RARITY_LABELS[rod.rod.maxRarity]}` },
            { label: "Quality", value: rod.rod.maxTier ? `Up to ${TIER_LABELS[rod.rod.maxTier]}` : "None" },
        ];
        const base = itemBase(rod);
        items.push({ ...base, stats: [...rows, ...(base.stats ?? [])], kind: "equipment", slot: "mainHand", rod: rod.rod, ...gear(rod) });
    }
    for (const axe of data.axes) {
        const bonus = (label: string, value: number) => (value > 0 ? [{ label, value: `+${value}` }] : []);
        const rows = [
            { label: "Plays", value: axe.axe.tags.map((tag) => tag[0]!.toUpperCase() + tag.slice(1)).join(", ") },
            ...bonus("Chop damage", axe.axe.chop),
            ...bonus("Strip yield", axe.axe.strip),
            ...bonus("Tap yield", axe.axe.tap),
        ];
        const base = itemBase(axe);
        items.push({ ...base, stats: [...rows, ...(base.stats ?? [])], kind: "equipment", slot: "mainHand", axe: axe.axe, ...gear(axe) });
    }
    for (const pickaxe of data.pickaxes) {
        const base = itemBase(pickaxe);
        const rows = [{ label: "Pick tier", value: `${pickaxe.pickaxe.tier}` }];
        items.push({ ...base, stats: [...rows, ...(base.stats ?? [])], kind: "equipment", slot: "mainHand", pickaxe: pickaxe.pickaxe, ...gear(pickaxe) });
    }
    for (const talisman of data.talismans) {
        items.push({ ...itemBase(talisman), kind: "talisman", modifiers: talisman.modifiers, effects: talisman.effects });
    }

    const recipes: RecipeDef[] = data.recipes;
    for (const material of data.materials) {
        items.push({ ...itemBase(material), kind: "material", skill: material.skill, stackSize: material.stackSize, weight: material.weight });
        if (!material.compact) continue;
        // A compact item never breaks back down: one recipe, one way.
        const { ratio } = material.compact;
        const amount = ratio.toLocaleString("en");
        items.push({
            id: compactId(material.id),
            kind: "material",
            name: `Compact ${material.name}`,
            icon: material.icon,
            rarity: material.rarity,
            description: `${amount} ${material.name}, pressed into one. There's no getting them back out.`,
            stats: [{ label: "Contains", value: `${amount} ${material.name}` }],
            skill: material.skill,
            stackSize: material.stackSize,
            weight: material.weight * ratio,
            compactOf: { itemId: material.id, ratio },
        });
        recipes.push({
            id: compactId(material.id),
            inputs: [{ itemId: material.id, quantity: ratio }],
            output: { itemId: compactId(material.id), quantity: 1 },
        });
    }

    for (const food of data.food) {
        if (food.meal) {
            const lasts = food.meal.lasts ?? GEO_MEAL_FIGHTS;
            const unit = GEO_MEAL_UNITS[food.meal.activity ?? "combat"];
            const stats = [{ label: "Lasts", value: `${lasts} ${lasts === 1 ? unit.one : unit.many}` }, ...(food.stats ?? [])];
            items.push({ ...itemBase(food), kind: "consumable", stackSize: food.stackSize, stats, meal: food.meal });
            continue;
        }
        const heal = food.heal === undefined ? [] : [{ type: "heal" as const, to: "self" as const, amount: food.heal }];
        const healRow = food.heal === undefined ? [] : [{ label: "Heals", value: `${food.heal}` }];
        items.push({
            ...itemBase(food),
            kind: "consumable",
            stackSize: food.stackSize,
            stats: [...healRow, ...(food.quick ? [{ label: "Quick", value: "Once a turn, free" }] : []), ...(food.stats ?? [])],
            food: { tags: food.tags, quick: food.quick, actions: [...heal, ...food.actions], effects: food.effects },
        });
    }
    for (const bait of data.bait) {
        items.push({ ...itemBase(bait), kind: "consumable", stackSize: bait.stackSize, bait: { scent: bait.scent } });
    }
    const { capabilities, run } = data.config.mining;
    for (const supply of data.supplies) {
        const stats = supply.supply;
        const rows =
            stats.kind === "fuel"
                ? [{ label: "Light", value: `+${stats.light}` }]
                : stats.kind === "charge"
                  ? [{ label: "Breaks", value: capabilities[stats.capability].name }, { label: "Noise", value: `${stats.noise}` }]
                  : stats.kind === "rail"
                    ? [{ label: "Track", value: `${stats.length} tiles` }]
                    : stats.kind === "lift"
                      ? [{ label: "Shaft", value: `${stats.length} tiles` }]
                      : stats.kind === "platform"
                        ? [{ label: "Planks", value: `${stats.length} tiles` }]
                        : stats.kind === "torch"
                          ? [{ label: "Lights", value: `${run.torch.radius} tiles` }]
                          : [{ label: "Climb", value: `${stats.length} tiles` }];
        const base = itemBase(supply);
        items.push({ ...base, stats: [...rows, ...(base.stats ?? [])], kind: "consumable", stackSize: supply.stackSize, supply: stats, ...(supply.skills && { skills: supply.skills }) });
    }
    for (const misc of data.misc) items.push({ ...itemBase(misc), kind: misc.kind, stackSize: misc.stackSize });

    const pets: PetDef[] = data.pets;
    for (const pet of pets) {
        for (const rarity of pet.rarities) {
            items.push({
                id: petItemId(pet.id, rarity),
                kind: "pet",
                petId: pet.id,
                name: pet.name,
                icon: pet.icon,
                rarity,
                description: pet.description,
                sellValue: pet.sellValue?.[rarity],
            });
        }
    }
    for (const held of data["pet-items"]) {
        items.push({ ...itemBase(held), kind: "petItem", stackSize: held.stackSize, modifiers: held.modifiers, xpBoost: held.xpBoost });
    }
    const structures: StructureDef[] = data.structures.map((entry) => ({
        id: entry.id,
        name: entry.name,
        icon: entry.icon,
        description: entry.description,
        stats: entry.stats ?? [],
        cost: entry.cost,
        size: entry.size ?? { width: 1, height: 1 },
        requiredLevel: entry.requiredLevel ?? 0,
        effect: entry.effect,
    }));

    // Every fish is a regular, tradable material, plus a Soulbound item per
    // quality tier: account-bound, for the collection log, quests or a fillet.
    const fish: FishDef[] = data.fish;
    for (const entry of fish) {
        const base = { kind: "material", skill: "fishing", stackSize: 999, name: entry.name, icon: entry.icon, rarity: entry.rarity } as const;
        items.push({
            ...base,
            id: fishItemId(entry.id),
            description: entry.description,
            stats: fishStats(entry, data.bait),
            sellValue: data.config.fishing.sellValue[entry.rarity],
        });
        for (const tier of GEO_QUALITY_TIERS) {
            items.push({
                ...base,
                id: qualityFishItemId(entry.id, tier),
                description: `A ${TIER_LABELS[tier]}-quality ${entry.name.toLowerCase()}. Soulbound: turn it in at the Angler for the collection log, or fillet it.`,
                quality: tier,
                soulbound: true,
                // Never sold: a Soulbound item has no NPC price.
                sellValue: 0,
            });
        }
    }

    const foragingCards: ForagingCardDef[] = data.cards.flatMap((card) =>
        card.forage
            ? [{ id: card.id, ...card.forage, axeTag: card.forage.axeTag ?? null, noise: card.forage.noise ?? (card.forage.family === "chop" ? 1 : 0) }]
            : [],
    );
    const miningCards: MiningCardDef[] = data.cards.flatMap((card) =>
        card.mine
            ? [
                  {
                      id: card.id,
                      ...card.mine,
                      dig: card.mine.dig ?? null,
                      uses: card.mine.uses ?? null,
                      reveal: card.mine.reveal ?? null,
                      only: card.mine.only ?? null,
                      fortune: card.mine.fortune ?? 0,
                      leaves: card.mine.leaves ?? "air",
                      ease: card.mine.ease ?? 0,
                  },
              ]
            : [],
    );
    const caves: CaveDef[] = data.caves;
    const setPieces: SetPieceDef[] = data["set-pieces"].map((piece) => parseSetPiece(piece.id, piece.name, piece.map, piece.mirror));
    const trees: TreeDef[] = data.trees.map((tree) => ({ ...tree, layers: tree.layers ?? data.config.foraging.layers }));

    const foods: FoodDef[] = items.flatMap((item) =>
        item.kind === "consumable" && item.food ? [{ id: item.id, name: item.name, ...item.food }] : [],
    );

    const layouts = buildLayouts(data);

    const content: GameContent = {
        statuses: byId<StatusDef>(data.statuses, "status"),
        cards: byId(cards, "card"),
        foods: byId(foods, "food"),
        items: byId(items, "item"),
        pets: byId(pets, "pet"),
        fish: byId(fish, "fish"),
        trees: byId(trees, "tree"),
        foragingCards: byId(foragingCards, "foraging card"),
        caves: byId(caves, "cave"),
        setPieces: byId(setPieces, "set piece"),
        miningCards: byId(miningCards, "mining card"),
        crops: byId<CropDef>(data.crops, "crop"),
        pests: byId<PestDef>(
            data.pests.map((pest) => ({ ...pest, hp: pest.hp ?? 1, bounty: pest.bounty ?? 0 })),
            "pest",
        ),
        mutations: byId<MutationDef>(data.mutations, "mutation"),
        structures: byId(structures, "structure"),
        farmEvents: byId<FarmEventDef>(data["farm-events"], "farm event"),
        enemies: byId<EnemyDef>(data.enemies, "enemy"),
        vendors: byId<VendorDef>(data.vendors, "vendor"),
        reforges: byId<ReforgeDef>(data.reforges, "reforge"),
        mayors: byId<MayorDef>(data.mayors, "mayor"),
        dungeons: byId<DungeonDef>(
            data.dungeons.map((dungeon) => ({
                ...dungeon,
                bossModifiers: dungeon.bossModifiers ?? [],
                stars: dungeon.stars ?? null,
                roomStyle: dungeon.roomStyle ?? null,
                rooms: Object.fromEntries(Object.entries(dungeon.rooms).map(([key, room]) => [key, roomSpec(room)])),
                pool: dungeon.pool.map((entry) => ({ room: roomRef(entry.room), weight: entry.weight, max: entry.max ?? null })),
                layouts: layouts.filter((layout) => layout.dungeon === dungeon.id),
            })),
            "dungeon",
        ),
        dungeonLayouts: byId(layouts, "dungeon layout"),
        roomStyles: byId<RoomStyleDef>(data["room-styles"], "room style"),
        quests: byId<QuestDef>(
            data.quests.map((quest) => ({
                ...quest,
                giver: quest.giver ?? null,
                after: quest.after ?? [],
                unlocksTier: quest.unlocksTier ?? null,
                rewards: { coins: quest.rewards.coins ?? 0, items: quest.rewards.items ?? [] },
            })),
            "quest",
        ),
        slayer: byId<SlayerLineDef>(data.slayer, "Slayer line"),
        recipes: byId(recipes, "recipe"),
        chestTiers: byId<ChestTierDef>(data.config["chest-tiers"].tiers, "chest tier") as Record<GeoChestTier, ChestTierDef>,
    };
    return { content, chumBaitIds: new Set(data.bait.filter((bait) => bait.chum).map((bait) => bait.id)) };
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The fish's item page rows: when and in what it bites, the bait it goes for, its traits. */
function fishStats(fish: FishDef, bait: { id: string; name: string }[]): { label: string; value: string }[] {
    const rows = [
        { label: "Bites", value: fish.times.length > 0 ? fish.times.map(capitalize).join(", ") : "Any time" },
        { label: "Weather", value: fish.weather.length > 0 ? fish.weather.map(capitalize).join(", ") : "Any" },
    ];
    if (fish.baits.length > 0) rows.push({ label: "Goes for", value: fish.baits.map((id) => bait.find((b) => b.id === id)?.name ?? id).join(", ") });
    for (const trait of fish.traits) rows.push({ label: FISH_TRAIT_TEXT[trait].name, value: FISH_TRAIT_TEXT[trait].text });
    return rows;
}
