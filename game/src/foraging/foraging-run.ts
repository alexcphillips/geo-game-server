import { rollPools } from "../combat/combatants";
import { CONTENT, FORAGING } from "../content";
import type { ChestLootPool } from "../content/content.types";
import type { ItemAmount } from "../content/models";
import {
    AXE_BONUS_TAGS,
    IVY_COVERS,
    TREE_ANIMALS,
    TREE_GROWTHS,
    TREE_TRAITS,
    type AxeStats,
    type AxeTag,
    type ForageStep,
    type ForagingCardDef,
    type IvyCover,
    type TreeDef,
    type TreeEvent,
    type TreeGrowth,
    type TreeTarget,
    type TreeTrait,
} from "../content/foraging";
import { createRng, type Rng } from "../engine/rng";
import { withFortune } from "../farming/farm";

/**
 * The foraging tree Run: pure and seeded, like fishing. The tree is rolled
 * first (`rollTree`) so the player sees it before picking a hand; each step
 * takes the stored state and returns the next, and the repository saves it
 * with whatever it costs or gives in one transaction.
 *
 * Card rules are data: each card's `forage.steps` (`ForageStep`), read by
 * `runStep`. There is no switch on card id. Traits, growths and events are
 * fixed lists, so their behaviour is here, with their numbers in
 * `config/foraging.ts`.
 *
 * A turn: the card (Fatigue, then its steps, then what it stirs up), the
 * fall if Integrity is gone, else the tree's turn (last turn's warnings land,
 * Tap drips, everything living on it acts (`growthTurn`), new warnings).
 *
 * Chopping is how things are found: each chop stirs one up (`stirUp`), which
 * acts from the next turn. Everything found is on a clock (`growthTurn`),
 * with no dice, so `previewGrowths` can tell the player what's coming: it
 * gets better, then it's eaten, spoils or leaves. Fungus attacks the tree
 * itself. The fall loses whatever's still up there.
 *
 * Standing harvest is the skill; felling finishes it. Everything taken gives
 * XP (config `xp`) whether the tree falls or not, and the fall adds the logs
 * and the species' `xp` on top. Fatigue is the only limit on a Run.
 *
 * PLACEHOLDER: every number is the prototype's until the balance sim.
 */

export class ForagingRuleError extends Error {}

export type ForagingHandCard = { inventoryId: string; itemId: string; cardId: string; chargesLeft: number };

/** A tree as rolled for a player at a place, before the Run: saved so leaving and coming back doesn't reroll it. */
export type RolledTree = { speciesId: string; traits: TreeTrait[]; growths: TreeGrowth[] };

/** What the Run takes from the player when it starts, kept for the whole Run (the axe is locked). */
/** `fatigue`: extra Fatigue a fresh tree starts with (a foraging meal). */
export type ForagingSetup = { axe: AxeStats; fortune: number; fatigue?: number };

export type ForagingAction = { type: "play"; inventoryId: string; target?: TreeTarget } | { type: "walkAway" };

/**
 * felled: it fell, logs and XP. walked: walked away (or nothing left to
 * play), the tree saved as the work left it. spent: ended with no Fatigue
 * left, so the tree is done for this player and a new one grows; the haul
 * is kept either way.
 */
export type ForagingResult = {
    kind: "felled" | "walked" | "spent";
    turns: number;
    /** Everything the Run gave, logs included. */
    haul: ItemAmount[];
    xp: number;
    /** What was still on the tree: bark, resin, canopy and growths left behind. */
    lost: ItemAmount[];
    reason: string;
};

/** Everything a foraging Run keeps between steps, in `geo.runs.state`. */
export type ForagingState = {
    kind: "foraging";
    seed: number;
    draws: number;
    tree: RolledTree;
    axe: AxeStats;
    fortune: number;
    hand: ForagingHandCard[];
    integrity: number;
    maxIntegrity: number;
    fatigue: number;
    maxFatigue: number;
    /** Turns played so far. */
    turn: number;
    notch: number;
    bark: number;
    canopy: number;
    /** Resin left in the tree's pool. */
    resin: number;
    /** Resin a turn while tapped, before a Sap Surge; null until tapped. */
    tapYield: number | null;
    /** What each growth still holds (Bracket Fungus: its size). Gone once harvested or scattered. */
    growths: Partial<Record<TreeGrowth, number>>;
    /** What the ivy covers, if there's ivy. */
    ivyOn: IvyCover | null;
    /** The fungus has been slathered in honey. */
    honied: boolean;
    /** Turns each growth has had on the tree, for those that keep count. */
    ages: Partial<Record<TreeGrowth, number>>;
    /** Logs the fall would give, and those Heart Rot has turned to punk wood. */
    logs: number;
    rotted: number;
    /** Hollow trees: closed until the cut reaches the Sapwood, then open until taken. Any tree's opens once a woodpecker has drilled it. */
    hollow: "closed" | "open" | "taken" | null;
    burlFreed: boolean;
    /** Knock on Wood played: hidden traits and the resin left are shown. */
    inspected: boolean;
    /** Once-per-Run cards already played, by inventory id. */
    usedOnce: string[];
    /** Warned this turn; they land at the end of the next. */
    warnings: TreeEvent[];
    /** Turns of Sap Surge left. */
    surgeTurns: number;
    /** Turns the bees stay calm (Smoke the Hive). */
    smoked: number;
    /** Bonus Foraging Fortune for the fall, from the card that fells the tree. */
    fellFortune: number;
    haul: Record<string, number>;
    message: string;
    lastTurn: string[];
    result: ForagingResult | null;
};

export type TreeLayer = "bark" | "sapwood" | "heartwood";

function species(tree: RolledTree, trees: Record<string, TreeDef> = CONTENT.trees): TreeDef {
    const def = trees[tree.speciesId];
    if (!def) throw new Error(`Unknown tree species "${tree.speciesId}"`);
    return def;
}

function pickWeighted<K extends string>(weights: [K, number][], roll: number): K | null {
    const entries = weights.filter(([, w]) => w > 0);
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    if (total <= 0) return null;
    let x = roll * total;
    for (const [key, weight] of entries) {
        x -= weight;
        if (x < 0) return key;
    }
    return entries[entries.length - 1]![0];
}

/**
 * The tree at a place: species by weight, one trait (a second at
 * `secondTraitChance`), and the fungus a sick tree shows from the start. Same seed, same tree.
 */
export function rollTree(seed: number, trees: Record<string, TreeDef> = CONTENT.trees): RolledTree {
    const rng = createRng(seed);
    const cfg = FORAGING;
    const speciesId = pickWeighted(
        Object.values(trees).map((tree) => [tree.id, tree.weight]),
        rng.next(),
    );
    if (!speciesId) throw new Error("No tree species in the content");
    const def = trees[speciesId]!;
    const traitWeight = (trait: TreeTrait) => def.traitWeights[trait] ?? cfg.traits[trait].weight;

    const traits: TreeTrait[] = [];
    const rollTrait = () => {
        const trait = pickWeighted(
            TREE_TRAITS.filter((t) => !traits.includes(t)).map((t) => [t, traitWeight(t)]),
            rng.next(),
        );
        if (trait) traits.push(trait);
    };
    rollTrait();
    if (rng.chance(cfg.secondTraitChance)) rollTrait();

    // Most of what's on a tree is found by chopping; a sick one shows it from the start.
    const growths: TreeGrowth[] = [];
    if (traits.includes("fungus-covered")) growths.push("bracket-fungus");
    if (traits.includes("rotten")) growths.push("heart-rot");
    return { speciesId, traits, growths };
}

/** What a chop is likeliest to find on a species, best first. */
export function likelyFinds(speciesId: string): TreeGrowth[] {
    const weights = CONTENT.trees[speciesId]?.growthWeights ?? {};
    return TREE_GROWTHS.filter((id) => (weights[id] ?? 0) > FORAGING.growths[id].weight).sort((a, b) => weights[b]! - weights[a]!);
}

/** The traits a player can see: the visible ones, and the hidden ones once inspected. */
export function visibleTraits(tree: RolledTree, inspected = false): TreeTrait[] {
    return tree.traits.filter((trait) => inspected || FORAGING.traits[trait].visible);
}

/** Refuses a hand with a card that isn't foraging's, or that the axe can't play. */
function checkHand(hand: ForagingHandCard[], axe: AxeStats) {
    for (const card of hand) {
        const rules = CONTENT.foragingCards[card.cardId];
        if (!rules) throw new ForagingRuleError("That isn't a foraging card");
        if (rules.axeTag && !axe.tags.includes(rules.axeTag)) {
            throw new ForagingRuleError(`${CONTENT.cards[card.cardId]?.name ?? card.cardId} needs an axe that can ${rules.axeTag}`);
        }
    }
}

export function newForagingState(tree: RolledTree, hand: ForagingHandCard[], setup: ForagingSetup, seed: number): ForagingState {
    const cfg = FORAGING;
    const def = species(tree);
    checkHand(hand, setup.axe);
    const has = (trait: TreeTrait) => tree.traits.includes(trait);
    const integrity = Math.max(
        1,
        Math.round(def.integrity * (has("rotten") ? cfg.rotten.integrity : 1) * (has("ancient") ? cfg.ancient.integrity : 1)),
    );
    const growths: Partial<Record<TreeGrowth, number>> = {};
    for (const growth of tree.growths) growths[growth] = cfg.growths[growth].quantity;
    return {
        kind: "foraging",
        seed,
        draws: 0,
        tree,
        axe: setup.axe,
        fortune: setup.fortune,
        hand,
        integrity,
        maxIntegrity: integrity,
        fatigue: cfg.fatigue + (setup.fatigue ?? 0),
        maxFatigue: cfg.fatigue + (setup.fatigue ?? 0),
        turn: 0,
        notch: 0,
        bark: def.bark.quantity,
        canopy: def.canopy.quantity,
        resin: Math.round(def.resin * (has("sap-rich") ? cfg.sapRich.resin : 1)),
        tapYield: null,
        growths,
        ivyOn: growths.ivy === undefined ? null : "canopy",
        honied: false,
        ages: {},
        logs: def.logs.quantity,
        rotted: 0,
        hollow: has("hollow") ? "closed" : null,
        burlFreed: false,
        inspected: false,
        usedOnce: [],
        warnings: [],
        surgeTurns: 0,
        smoked: 0,
        fellFortune: 0,
        haul: {},
        message: `A ${def.name.toLowerCase()} stands before you.`,
        lastTurn: [],
        result: null,
    };
}

/**
 * What a tree walked away from keeps for its next Run: the tree as the work
 * left it, Fatigue spent and turns played included, so coming back refills
 * nothing. Not the hand, the axe or the haul (already given).
 */
export type TreeProgress = Omit<ForagingState, "kind" | "seed" | "draws" | "tree" | "axe" | "fortune" | "hand" | "haul" | "message" | "lastTurn" | "result">;

export function treeProgress(state: ForagingState): TreeProgress {
    const { kind: _kind, seed: _seed, draws: _draws, tree: _tree, axe: _axe, fortune: _fortune, hand: _hand, haul: _haul, message: _message, lastTurn: _lastTurn, result: _result, ...progress } = state;
    return structuredClone(progress);
}

/** A Run on a tree walked away from before: where it was left, with this Run's hand and axe. */
export function resumeForagingState(tree: RolledTree, progress: TreeProgress, hand: ForagingHandCard[], setup: ForagingSetup, seed: number): ForagingState {
    const def = species(tree);
    checkHand(hand, setup.axe);
    return {
        kind: "foraging",
        seed,
        draws: 0,
        tree,
        axe: setup.axe,
        fortune: setup.fortune,
        hand,
        ...structuredClone(progress),
        haul: {},
        message: `You're back at the ${def.name.toLowerCase()}.`,
        lastTurn: [],
        result: null,
    };
}

/** A tree no one has worked yet, as a Run on it would start: for showing it before the Run. */
export function untouchedTree(tree: RolledTree): TreeProgress {
    return treeProgress(newForagingState(tree, [], { axe: { tags: [], chop: 0, strip: 0, tap: 0 }, fortune: 0 }, 0));
}

/** Whether any card in the hand can be played: a Run with none ends on its own. */
export const canPlayAny = (state: ForagingState) => state.hand.some((entry) => cantPlay(state, entry) === null);

/** The layer the cut has reached, from the Integrity left. */
export function exposedLayer(state: Pick<ForagingState, "tree" | "integrity" | "maxIntegrity">): TreeLayer {
    const { layers } = species(state.tree);
    const share = state.integrity / state.maxIntegrity;
    if (share > layers.sapwood) return "bark";
    if (share > layers.heartwood) return "sapwood";
    return "heartwood";
}

/** What a harvest can aim at right now: growths still there, and an open hollow. */
export function harvestTargets(state: ForagingState): TreeTarget[] {
    const targets: TreeTarget[] = TREE_GROWTHS.filter((growth) => growth !== "woodpecker" && growth !== state.ivyOn && (state.growths[growth] ?? 0) > 0);
    if (state.hollow === "open") targets.push("hollow");
    return targets;
}

/** What the ivy can be trained over now: what's there, but for what it already covers. */
function wrapTargets(state: ForagingState): IvyCover[] {
    if (state.growths.ivy === undefined) return [];
    return IVY_COVERS.filter((cover) => {
        if (cover === state.ivyOn) return false;
        if (cover === "canopy") return true;
        if (cover === "bark") return state.bark > 0;
        return state.growths[cover] !== undefined;
    });
}

/** What a card in the hand can aim at now; empty when it isn't aimed. */
export function cardTargets(state: ForagingState, card: ForagingHandCard): TreeTarget[] {
    if (state.result) return [];
    const steps = CONTENT.foragingCards[card.cardId]?.steps ?? [];
    if (steps.some((step) => step.act === "harvest")) return harvestTargets(state);
    if (steps.some((step) => step.act === "wrap")) return wrapTargets(state);
    return [];
}

/** Why a card can't be played now, or null if it can. Reasons a step would refuse are checked too. */
export function cantPlay(state: ForagingState, card: ForagingHandCard): string | null {
    if (state.result) return "The Run is over";
    const rules = CONTENT.foragingCards[card.cardId];
    if (!rules) return "That isn't a foraging card";
    if (card.chargesLeft <= 0) return "That card has faded";
    if (rules.oncePerRun && state.usedOnce.includes(card.inventoryId)) return "Once per Run";
    if (rules.fatigue > state.fatigue) return "Too tired";
    for (const step of rules.steps) {
        if (step.act === "take" && step.part === "bark") {
            if (state.ivyOn === "bark") return "Ivy covers the bark";
            if (state.bark <= 0) return "No bark left";
        }
        if (step.act === "take" && step.part === "canopy") {
            if (state.ivyOn === "canopy") return "Ivy covers the canopy";
            if (state.canopy <= 0) return "The canopy's bare";
        }
        if (step.act === "tap" && state.tapYield !== null) return "Already tapped";
        if (step.act === "harvest" && harvestTargets(state).length === 0) return "Nothing to harvest";
        if (step.act === "smoke" && state.growths.beehive === undefined) return "No hive to smoke";
        if (step.act === "honey") {
            if (state.growths["bracket-fungus"] === undefined) return "No fungus to slather";
            if (state.honied) return "Already slathered";
            if ((state.growths.beehive ?? 0) < step.cost && (state.haul.honey ?? 0) < step.cost) return `Needs ${step.cost} honey, in the hive or from this Run`;
        }
        if (step.act === "wrap" && wrapTargets(state).length === 0) return "No ivy to train";
        if (step.act === "rattle" && state.growths["grub-colony"] === undefined && !hasRoom(state)) return "The tree's too busy";
    }
    return null;
}

/** One step of a Run. Throws ForagingRuleError for anything the player can't do now. */
export function stepForaging(prev: ForagingState, action: ForagingAction): ForagingState {
    if (prev.result) throw new ForagingRuleError("The Run is over");
    const rng = createRng(prev.seed, prev.draws);
    const state: ForagingState = structuredClone(prev);
    state.lastTurn = [];
    if (action.type === "walkAway") {
        end(state, "walked", "You walk away with what you've got. The tree stays.");
    } else {
        playCard(state, action.inventoryId, action.target, rng);
    }
    state.draws = rng.draws();
    return state;
}

type Turn = {
    state: ForagingState;
    rules: ForagingCardDef;
    def: TreeDef;
    rng: Rng;
    target?: TreeTarget;
    /** Extra turns everything living on the tree takes (Sit and Watch). */
    watched: number;
    /** What this turn's chop found: it acts from the next. */
    found: TreeGrowth | null;
    say: (line: string) => void;
    /** Smoked this turn: the calm starts counting down next turn. */
    smokedNow?: boolean;
};

function playCard(state: ForagingState, inventoryId: string, target: TreeTarget | undefined, rng: Rng) {
    const card = state.hand.find((entry) => entry.inventoryId === inventoryId);
    if (!card) throw new ForagingRuleError("That card isn't in your hand");
    const refused = cantPlay(state, card);
    if (refused) throw new ForagingRuleError(refused);
    const rules = CONTENT.foragingCards[card.cardId]!;
    const def = species(state.tree);
    const say = (line: string) => state.lastTurn.push(line);

    card.chargesLeft -= 1;
    if (rules.oncePerRun) state.usedOnce.push(inventoryId);
    state.fatigue = Math.min(state.maxFatigue, state.fatigue - rules.fatigue);
    if (rules.fatigue < 0) say(`+${-rules.fatigue} Fatigue`);
    state.turn += 1;

    const turn: Turn = { state, rules, def, rng, target, watched: 0, found: null, say };
    for (const step of rules.steps) runStep(turn, step);
    stirUp(turn);

    if (state.integrity <= 0) {
        state.integrity = 0;
        fall(state, rng);
        return;
    }
    treeTurn(turn);
    if (!canPlayAny(state)) {
        end(state, "walked", "Nothing left you can do. You walk away with what you've got.");
        return;
    }
    state.message = state.lastTurn[state.lastTurn.length - 1] ?? "";
}

const name = (itemId: string) => CONTENT.items[itemId]?.name ?? itemId;

/** Adds to the haul. */
function gain(turn: Turn, itemId: string, quantity: number) {
    if (quantity <= 0) return;
    const { state, say } = turn;
    state.haul[itemId] = (state.haul[itemId] ?? 0) + quantity;
    say(`+${quantity} ${name(itemId)}`);
}

const hasTag = (tag: AxeTag | null, tags: readonly AxeTag[]) => tag !== null && tags.includes(tag);

function runStep(turn: Turn, step: ForageStep) {
    const { state, rules, def, say } = turn;
    const cfg = FORAGING;
    const has = (trait: TreeTrait) => state.tree.traits.includes(trait);
    switch (step.act) {
        case "damage": {
            const axeChop = hasTag(rules.axeTag, AXE_BONUS_TAGS.chop) ? state.axe.chop : 0;
            let dealt = 0;
            for (let hit = 0; hit < (step.hits ?? 1); hit++) {
                const stripped = state.bark < cfg.strippedBark.below ? cfg.strippedBark.bonus : 0;
                let damage = step.amount + axeChop + (step.perNotch ?? cfg.notch.damage) * state.notch + stripped + cfg.heartRot.damage * state.rotted;
                if (has("knotty")) damage *= step.knotty ?? 1;
                if (has("rotten")) damage *= cfg.rotten.damage;
                const hitDamage = Math.max(1, Math.round(damage));
                state.integrity -= hitDamage;
                dealt += hitDamage;
            }
            say(`−${dealt} Integrity`);
            if (step.spendNotch && state.notch > 0) {
                if (state.integrity <= 0) state.fellFortune += (step.fortunePerNotch ?? 0) * state.notch;
                say(`Spent ${state.notch} Notch`);
                state.notch = 0;
            }
            return;
        }
        case "notch":
            state.notch = Math.min(cfg.notch.max, state.notch + step.amount);
            say(`Notch ${state.notch}`);
            return;
        case "take": {
            const knotty = has("knotty") ? (step.knotty ?? 1) : 1;
            const strip = hasTag(rules.axeTag, AXE_BONUS_TAGS.strip) ? state.axe.strip : 0;
            const amount = Math.round(step.amount * knotty) + strip;
            if (step.part === "canopy") {
                const taken = Math.min(amount, state.canopy);
                state.canopy -= taken;
                gain(turn, def.canopy.itemId, taken);
                return;
            }
            const layer = step.part === "bark" ? "bark" : exposedLayer(state);
            if (layer === "bark") {
                const taken = state.ivyOn === "bark" ? 0 : Math.min(amount, state.bark);
                state.bark -= taken;
                if (taken === 0) say("No bark left to take");
                gain(turn, def.bark.itemId, taken);
            } else if (layer === "sapwood") {
                gain(turn, def.sapwood, amount);
            } else {
                gain(turn, has("rotten") ? cfg.items.punkWood : def.heartwood, amount);
            }
            return;
        }
        case "freeBurl":
            if (has("burl") && !state.burlFreed && exposedLayer(state) !== "bark") {
                state.burlFreed = true;
                say("The burl comes free");
                gain(turn, cfg.items.burl.itemId, cfg.items.burl.quantity);
            }
            return;
        case "tap": {
            const base = has("sap-rich") ? cfg.sapRich.tap : cfg.tap.perTurn;
            state.tapYield = base + (hasTag(rules.axeTag, AXE_BONUS_TAGS.tap) ? state.axe.tap : 0);
            say(`Tapped: ${state.tapYield} resin a turn while it lasts`);
            return;
        }
        case "smoke":
            state.smoked = step.turns;
            turn.smokedNow = true;
            say(`The bees calm down for ${step.turns} turns`);
            return;
        case "harvest":
            harvest(turn, step.share ?? 1);
            return;
        case "honey":
            // From the hive if it holds enough (it stays and fills again, and swarms later), else from this Run's haul.
            if ((state.growths.beehive ?? 0) >= step.cost) {
                state.growths.beehive = state.growths.beehive! - step.cost;
                say(`${step.cost} ${name("honey")} from the hive: the fungus soaks it up`);
            } else {
                state.haul.honey = (state.haul.honey ?? 0) - step.cost;
                if (state.haul.honey === 0) delete state.haul.honey;
                say(`−${step.cost} ${name("honey")}: the fungus soaks it up`);
            }
            state.honied = true;
            return;
        case "wrap": {
            const cover = IVY_COVERS.find((id) => id === turn.target);
            if (!cover || !wrapTargets(state).includes(cover)) throw new ForagingRuleError("Pick what to train the ivy over");
            state.ivyOn = cover;
            say(`The ivy creeps over the ${partName(cover)}`);
            return;
        }
        case "rattle":
            addGrubs(state, step.grubs);
            say("Grubs come wriggling out of the bark");
            return;
        case "watch":
            turn.watched += step.turns;
            return;
        case "inspect": {
            state.inspected = true;
            const hidden = state.tree.traits.filter((trait) => !cfg.traits[trait].visible);
            say(hidden.length > 0 ? `It rings ${hidden.map((t) => cfg.traits[t].name).join(", ")}` : "Nothing hidden");
            say(`${state.resin} resin left in it`);
            return;
        }
    }
}

const partName = (id: TreeTarget) => (id === "canopy" || id === "bark" || id === "hollow" ? id : FORAGING.growths[id].name.toLowerCase());

function addGrubs(state: ForagingState, grubs: number) {
    state.growths["grub-colony"] = Math.min(FORAGING.growths["grub-colony"].max, (state.growths["grub-colony"] ?? 0) + grubs);
}

/** A roll of `pools` per `times`, joined up, into the haul. */
function gainRolls(turn: Turn, pools: ChestLootPool[], times: number) {
    const rolled: Record<string, number> = {};
    for (let i = 0; i < times; i++) {
        for (const drop of rollPools(pools, turn.rng)) rolled[drop.itemId] = (rolled[drop.itemId] ?? 0) + drop.quantity;
    }
    for (const [itemId, quantity] of Object.entries(rolled)) gain(turn, itemId, quantity);
}

function harvest(turn: Turn, share: number) {
    const { state, say } = turn;
    const cfg = FORAGING;
    const targets = harvestTargets(state);
    const target = turn.target ?? (targets.length === 1 ? targets[0] : undefined);
    if (!target) throw new ForagingRuleError("Pick what to harvest");
    if (!targets.includes(target) || target === "canopy" || target === "bark") throw new ForagingRuleError("That isn't there to harvest");
    if (target === "hollow") {
        state.hollow = "taken";
        gainRolls(turn, cfg.hollowLoot, 1);
        for (const drop of cfg.traits.hollow.drops ?? []) {
            if (turn.rng.chance(drop.chance)) gain(turn, drop.itemId, 1);
        }
        return;
    }
    const extra = target === "beehive" && state.smoked > 0 ? 0 : (cfg.growths[target].harvestFatigue ?? 0);
    if (extra > state.fatigue) throw new ForagingRuleError(`Too tired: the ${cfg.growths[target].name} takes ${extra} more Fatigue`);
    if (extra > 0) {
        state.fatigue -= extra;
        say(`Hard work: −${extra} Fatigue`);
    }
    const held = state.growths[target] ?? 0;
    const amount = target === "ivy" ? held : target === "glowcap" ? (isGlowing(state) ? cfg.glowcap.open : 1) : Math.max(1, Math.floor(held * share));
    if (amount < held) state.growths[target] = held - amount;
    else drop(state, target);
    say(target === "squirrel" ? "You raid the squirrel's stash" : `${cfg.growths[target].name} harvested`);
    gain(turn, cfg.growths[target].itemId ?? turn.def.canopy.itemId, amount);
    if (target === "squirrel") gainRolls(turn, cfg.stash.pools, Math.floor(amount / cfg.stash.per));
    if (target === "bracket-fungus" && state.honied) {
        gainRolls(turn, cfg.honied.pools, Math.max(1, Math.floor(amount / cfg.honied.per)));
        if (amount === held) state.honied = false;
    }
    if (target === "heart-rot") say("The rot's cut out");
    if (target === "ivy") {
        say(`The ${partName(state.ivyOn ?? "canopy")}'s clear`);
        state.ivyOn = null;
    }
}

/** Room on the tree for something else. */
const hasRoom = (state: Pick<ForagingState, "growths">) => Object.keys(state.growths).length < FORAGING.find.max;

/** It's gone from the tree, clock and all. */
function drop(state: Pick<ForagingState, "growths" | "ages">, id: TreeGrowth) {
    delete state.growths[id];
    delete state.ages[id];
}

/** The Glowcap is open this turn. */
export function isGlowing(state: Pick<ForagingState, "ages">): boolean {
    const age = state.ages.glowcap ?? 0;
    return age > 0 && age % FORAGING.glowcap.every === 0;
}

/**
 * What a chop does to the tree: a loud one scares off a woodpecker, and any
 * finds something new if there's room. Loud finds mostly animals, quiet none;
 * deeper cuts find more of it.
 */
function stirUp(turn: Turn) {
    const { state, rules, def, rng, say } = turn;
    const { find, growths } = FORAGING;
    if (state.integrity <= 0 || !rules.steps.some((step) => step.act === "damage")) return;
    const isLoud = rules.noise >= find.loud;
    if (isLoud && state.growths.woodpecker !== undefined) {
        drop(state, "woodpecker");
        if (state.growths["grub-colony"] !== undefined) state.ages["grub-colony"] = 0;
        say("The noise scares off the woodpecker");
    }
    if (!hasRoom(state)) return;
    const layer = exposedLayer(state);
    const weight = (id: TreeGrowth): number => {
        if (state.growths[id] !== undefined) return 0;
        if (id === "woodpecker" && (isLoud || state.growths["grub-colony"] === undefined || state.ivyOn === "grub-colony")) return 0;
        if (id === "squirrel" && state.canopy <= 0) return 0;
        if (id === "heart-rot" && (state.rotted > 0 || state.tree.traits.includes("rotten") || state.logs <= 1)) return 0;
        if (id === "bracket-fungus" && state.bark <= 0) return 0;
        if (id === "glowcap" && layer === "bark") return 0;
        const base = def.growthWeights[id] ?? growths[id].weight;
        if (!TREE_ANIMALS.includes(id)) return base;
        return rules.noise === 0 ? 0 : isLoud ? base * find.animals : base;
    };
    const id = pickWeighted(TREE_GROWTHS.map((growth) => [growth, weight(growth)]), rng.next());
    if (!id) return;
    const deeper = layer === "bark" || growths[id].quantity === 0 ? 0 : find.deeper[layer];
    state.growths[id] = Math.min(growths[id].max, growths[id].quantity + deeper);
    if (id === "ivy") state.ivyOn = "canopy";
    turn.found = id;
    say(`Found: ${growths[id].name}`);
}

/** A tree as it stands, before or during a Run: all the living things on it read. */
type LivingTree = TreeProgress & { tree: RolledTree };

/**
 * What one thing on the tree does on its turn; `idle` when it can't. `clock`:
 * turns until the next thing worth knowing about it (1 is this turn), if any.
 */
export type GrowthMove = { id: TreeGrowth; text: string; idle: boolean; clock: number | null };

/** Everything on the tree but `found` takes its turn, in `TREE_GROWTHS` order. Changes `s`. No dice. */
function growthTurn(s: LivingTree, found: TreeGrowth | null = null): GrowthMove[] {
    const cfg = FORAGING;
    const def = species(s.tree);
    const moves: GrowthMove[] = [];
    const add = (id: TreeGrowth, text: string, { idle = false, clock = null }: { idle?: boolean; clock?: number | null } = {}) => moves.push({ id, text, idle, clock });
    const isFree = (cover: IvyCover) => s.ivyOn !== cover;
    const fruit = name(def.canopy.itemId);
    // Only what was here as the turn began, and nothing just found.
    const here = TREE_GROWTHS.filter((id) => s.growths[id] !== undefined && id !== found);

    for (const id of here) {
        const held = s.growths[id] ?? 0;
        const age = s.ages[id] ?? 0;
        const { max } = cfg.growths[id];
        switch (id) {
            case "beehive": {
                if (s.smoked > 0) {
                    add(id, "Dozing in the smoke", { idle: true });
                    break;
                }
                const clock = Math.ceil(Math.max(0, max - held) / cfg.hive.honey) + 1;
                if (clock === 1) {
                    drop(s, id);
                    add(id, "Swarms, and takes the honey", { clock });
                    break;
                }
                const honey = Math.min(cfg.hive.honey, max - held);
                const grown = Math.max(0, Math.min(cfg.hive.fruit, Math.round(def.canopy.quantity * cfg.canopyMax) - s.canopy));
                s.growths[id] = held + honey;
                s.canopy += grown;
                add(id, `+${honey} Honey${grown > 0 ? `, +${grown} ${fruit}` : ""}. Swarms in ${clock}`, { clock });
                break;
            }
            case "bracket-fungus": {
                const grown = Math.min(s.tree.traits.includes("fungus-covered") ? cfg.fungus.coveredGrowth : cfg.fungus.growth, max - held);
                if (grown <= 0) add(id, "As big as it gets", { idle: true });
                else if (s.bark <= 0 || !isFree("bark")) add(id, "No bark it can eat", { idle: true });
                else {
                    s.bark -= 1;
                    s.growths[id] = held + grown;
                    add(id, `Eats 1 bark, grows ${grown}`);
                }
                break;
            }
            case "heart-rot":
                if (s.logs <= 1) add(id, "Nothing left to rot", { idle: true });
                else {
                    s.logs -= 1;
                    s.rotted += 1;
                    add(id, "Rots 1 log");
                }
                break;
            case "glowcap": {
                const left = cfg.glowcap.every - (age % cfg.glowcap.every);
                s.ages[id] = age + 1;
                if (isGlowing({ ages: { glowcap: age } })) add(id, "Open now, closes after this turn", { clock: 1 });
                else add(id, left === 1 ? "Opens next turn" : `Opens in ${left} turns`, { idle: true, clock: left });
                break;
            }
            case "grub-colony": {
                const grown = Math.min(cfg.grubs.growth, max - held);
                s.growths[id] = held + Math.max(0, grown);
                const growing = grown > 0 ? `+${grown} grubs` : "As fat as they get";
                if (s.growths.woodpecker !== undefined || !isFree("grub-colony")) {
                    add(id, growing, { idle: grown <= 0 });
                    break;
                }
                s.ages[id] = age + 1;
                const clock = Math.max(1, cfg.grubs.woodpeckerAfter - age);
                if (clock === 1 && hasRoom(s)) {
                    s.growths.woodpecker = cfg.growths.woodpecker.quantity;
                    add(id, `${growing}. A woodpecker comes`, { clock });
                } else add(id, clock === 1 ? growing : `${growing}. Woodpecker in ${clock}`, { clock: clock === 1 ? null : clock, idle: grown <= 0 && clock === 1 });
                break;
            }
            case "woodpecker": {
                const food = s.growths["grub-colony"] ?? 0;
                if (food <= 0 || !isFree("grub-colony")) {
                    drop(s, id);
                    add(id, "No grubs left: it flies off", { clock: 1 });
                    break;
                }
                const eaten = Math.min(food, cfg.woodpecker.eats);
                if (food > eaten) s.growths["grub-colony"] = food - eaten;
                else drop(s, "grub-colony");
                const ate = `Eats ${eaten} ${eaten === 1 ? "grub" : "grubs"}`;
                if (s.hollow === "open" || s.hollow === "taken") add(id, ate);
                else {
                    const clock = cfg.woodpecker.drillTurns - held;
                    s.growths[id] = held + 1;
                    if (clock <= 1) {
                        s.hollow = "open";
                        add(id, `${ate}, opens a hollow`, { clock: 1 });
                    } else add(id, `${ate}. Hollow in ${clock}`, { clock });
                }
                break;
            }
            case "squirrel": {
                const clock = Math.max(1, cfg.squirrelTurns - age);
                if (clock === 1) {
                    drop(s, id);
                    add(id, "Runs off with the stash", { clock });
                    break;
                }
                s.ages[id] = age + 1;
                const takes = held < max && s.canopy > 0 && isFree("canopy");
                if (takes) {
                    s.canopy -= 1;
                    s.growths[id] = held + 1;
                }
                add(id, `${takes ? `Stashes 1 ${fruit}` : "No fruit it can reach"}. Leaves in ${clock}`, { clock });
                break;
            }
            case "ivy":
                add(id, `Covers the ${partName(s.ivyOn ?? "canopy")}`, { idle: true });
        }
    }
    // Honey's only any use on fungus that's there.
    if (s.growths["bracket-fungus"] === undefined) s.honied = false;
    return moves;
}

/** What everything living on the tree does next turn, if it's left alone. Changes nothing. */
export function previewGrowths(tree: RolledTree, progress: TreeProgress): GrowthMove[] {
    return growthTurn(structuredClone({ ...progress, tree }));
}

/** The tree's turn, after a card that didn't fell it. */
function treeTurn(turn: Turn) {
    const { state, rng, say } = turn;
    const cfg = FORAGING;
    const has = (trait: TreeTrait) => state.tree.traits.includes(trait);

    for (const event of state.warnings) {
        if (event === "sap-surge") {
            state.surgeTurns = cfg.sapSurge.turns;
            say("Sap Surge! Resin's running");
        } else {
            if (state.hollow !== "closed") continue;
            state.hollow = "open";
            say("The trunk splits open: the hollow can be taken");
        }
    }
    state.warnings = [];

    if (state.tapYield !== null && state.resin > 0) {
        const drip = Math.min(state.resin, state.tapYield * (state.surgeTurns > 0 ? cfg.sapSurge.multiplier : 1));
        state.resin -= drip;
        gain(turn, cfg.items.resin, drip);
        if (state.resin === 0) say("The tap runs dry");
    }
    if (state.surgeTurns > 0) state.surgeTurns -= 1;

    for (let i = 0; i <= turn.watched; i++) {
        for (const move of growthTurn(state, i === 0 ? turn.found : null)) if (!move.idle) say(`${cfg.growths[move.id].name}: ${move.text}`);
    }
    if (state.smoked > 0 && !turn.smokedNow) state.smoked -= 1;

    // Only one warning a turn, so the player always has a turn to answer it.
    if (state.hollow === "closed" && exposedLayer(state) !== "bark") {
        state.warnings.push("exposed-hollow");
    } else if (state.resin > 0 && state.surgeTurns === 0 && rng.chance(has("rotten") ? cfg.rotten.eventChance : cfg.eventChance)) {
        state.warnings.push("sap-surge");
    }
    for (const event of state.warnings) say(cfg.events[event].warning);
}

function fall(state: ForagingState, rng: Rng) {
    const def = species(state.tree);
    const fortune = state.fortune + state.fellFortune;
    const parts = [
        { itemId: def.logs.itemId, quantity: state.logs },
        { itemId: FORAGING.items.punkWood, quantity: state.rotted },
        def.branches,
    ];
    for (const part of parts) {
        if (part.quantity > 0) state.haul[part.itemId] = (state.haul[part.itemId] ?? 0) + withFortune(part.quantity, fortune, rng);
    }
    state.lastTurn.push(`Timber! The ${def.name.toLowerCase()} falls`);
    end(state, "felled", `The ${def.name.toLowerCase()} is down.`);
}

/** Foraging XP for a haul: each item's `xp` in config, whether or not the tree fell. */
export function haulXp(haul: Record<string, number>): number {
    return Object.entries(haul).reduce((sum, [itemId, quantity]) => sum + (FORAGING.xp[itemId] ?? 0) * quantity, 0);
}

function end(state: ForagingState, kind: ForagingResult["kind"], reason: string) {
    const def = species(state.tree);
    // Out of Fatigue, a saved tree could never be worked again: it's done.
    if (kind === "walked" && state.fatigue <= 0) {
        kind = "spent";
        reason = "You're worn out. You keep what you've got, and a new tree will grow here.";
    }
    const cfg = FORAGING;
    const lost: ItemAmount[] = [];
    const left = (itemId: string, quantity: number) => {
        if (quantity > 0) lost.push({ itemId, quantity });
    };
    left(def.bark.itemId, state.bark);
    left(def.canopy.itemId, state.canopy);
    left(cfg.items.resin, state.resin);
    for (const growth of TREE_GROWTHS) left(cfg.growths[growth].itemId ?? def.canopy.itemId, growth === "woodpecker" ? 0 : state.growths[growth] ?? 0);
    state.result = {
        kind,
        turns: state.turn,
        haul: Object.entries(state.haul).map(([itemId, quantity]) => ({ itemId, quantity })),
        xp: haulXp(state.haul) + (kind === "felled" ? def.xp : 0),
        lost,
        reason,
    };
    state.message = reason;
}
