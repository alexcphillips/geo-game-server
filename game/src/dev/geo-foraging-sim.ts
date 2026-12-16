import { CONTENT, sellValueOf } from "../content";
import type { AxeStats, TreeGrowth, TreeTarget } from "../content/foraging";
import {
    cantPlay,
    cardTargets,
    newForagingState,
    previewGrowths,
    rollTree,
    stepForaging,
    treeProgress,
    type ForagingAction,
    type ForagingHandCard,
    type ForagingState,
} from "../foraging/foraging-run";

/**
 * Plays foraging Runs in-process, no Worker, for the balance pass: each hand
 * on every species, over many trees with their real trait rolls, by three
 * bots, and prints what a tree pays in coins (NPC sell value) and XP.
 * `npm run geo:foraging-sim`.
 *
 * The bots read the rules, not card ids: they try each legal play on a copy
 * of the state, since a step is pure.
 * - feller: chops for the fall and nothing else, the floor.
 * - forager: a careful player's rules of thumb. Harvests what's about to
 *   leave, taps early, takes bark and fruit, and keeps the Fatigue to fell.
 * - planner (`--planner`): for every legal play, rollouts by the forager on
 *   a fresh seed (it never sees the dice ahead), and the best mean. The
 *   skill ceiling: the gap to the forager is what playing well is worth.
 *
 * Flags: `--seeds N` trees per species (default 40), `--planner`,
 * `--goal xp` (the planner plays for XP, not coins),
 * `--rollouts N` (default 8), `--hand <name,…>`, `--tree <species>`.
 */

type HandDef = { name: string; axe: string; cards: string[]; plan: string };

const HANDS: HandDef[] = [
    { name: "starter", axe: "felling-axe", cards: ["hack", "heavy-swing", "gentle-hands", "gentle-pick", "catch-breath"], plan: "the starter kit" },
    { name: "finisher", axe: "felling-axe", cards: ["gentle-hands", "gentle-pick", "undercut", "clean-fell", "catch-breath"], plan: "harvest, then a notched fell" },
    { name: "fell", axe: "felling-axe", cards: ["undercut", "clean-fell", "heavy-swing", "hack", "catch-breath"], plan: "notch and fell for Fortune" },
    { name: "bark", axe: "hatchet", cards: ["careful-cut", "peel-bark", "gentle-hands", "hack", "catch-breath"], plan: "bark, layers and the burl" },
    { name: "resin", axe: "foresters-axe", cards: ["tap", "careful-cut", "gentle-hands", "hack", "catch-breath"], plan: "tap early, chop slow" },
    { name: "wildlife", axe: "felling-axe", cards: ["smoke-the-hive", "light-touch", "gentle-hands", "hack", "sit-and-watch"], plan: "let growths ripen" },
    { name: "fungus", axe: "hatchet", cards: ["honey-slather", "smoke-the-hive", "gentle-hands", "hack", "rattle-the-trunk"], plan: "honey on fungus" },
];

const arg = (flag: string) => {
    const at = process.argv.indexOf(flag);
    return at === -1 ? undefined : process.argv[at + 1];
};
const SEEDS = Number(arg("--seeds") ?? 40);
const ROLLOUTS = Number(arg("--rollouts") ?? 8);
const PLANNER = process.argv.includes("--planner");
const ONLY_HAND = arg("--hand");
const ONLY_TREE = arg("--tree");
const MAX_STEPS = 60;

const value = (itemId: string) => {
    const item = CONTENT.items[itemId];
    return item ? sellValueOf(item) : 0;
};
const haulValue = (haul: Record<string, number>) => Object.entries(haul).reduce((sum, [id, q]) => sum + value(id) * q, 0);

function axeStats(axeId: string): AxeStats {
    const axe = CONTENT.items[axeId] as unknown as { axe?: Partial<AxeStats> };
    if (!axe?.axe) throw new Error(`No axe "${axeId}"`);
    return { tags: axe.axe.tags ?? [], chop: axe.axe.chop ?? 0, strip: axe.axe.strip ?? 0, tap: axe.axe.tap ?? 0 };
}

const handCards = (hand: HandDef): ForagingHandCard[] =>
    hand.cards.map((id, i) => ({ inventoryId: `c${i}`, itemId: `card.forage.${id}`, cardId: `forage.${id}`, chargesLeft: 999 }));

/** Every play the rules allow now, aimed plays once per target. */
function legalActions(state: ForagingState): ForagingAction[] {
    const actions: ForagingAction[] = [];
    for (const card of state.hand) {
        if (cantPlay(state, card) !== null) continue;
        const targets = cardTargets(state, card);
        if (targets.length === 0) actions.push({ type: "play", inventoryId: card.inventoryId });
        else for (const target of targets) actions.push({ type: "play", inventoryId: card.inventoryId, target });
    }
    return actions;
}

function tryStep(state: ForagingState, action: ForagingAction): ForagingState | null {
    try {
        return stepForaging(state, action);
    } catch {
        return null;
    }
}

const rulesOf = (state: ForagingState, action: ForagingAction) => {
    if (action.type !== "play") return null;
    const card = state.hand.find((c) => c.inventoryId === action.inventoryId)!;
    return { card, rules: CONTENT.foragingCards[card.cardId]! };
};
const isChop = (state: ForagingState, action: ForagingAction) => !!rulesOf(state, action)?.rules.steps.some((s) => s.act === "damage");

type Policy = (state: ForagingState) => ForagingAction;

/** Chop with the most damage per Fatigue that can be paid; rest when out. */
function bestChop(state: ForagingState): { action: ForagingAction; next: ForagingState; perFatigue: number } | null {
    let best: { action: ForagingAction; next: ForagingState; perFatigue: number; fells: boolean } | null = null;
    for (const action of legalActions(state)) {
        if (!isChop(state, action)) continue;
        const next = tryStep(state, action);
        if (!next) continue;
        const dealt = state.integrity - next.integrity;
        const cost = Math.max(1, rulesOf(state, action)!.rules.fatigue);
        const fells = next.result?.kind === "felled";
        const perFatigue = dealt / cost;
        // Felling now beats anything; then the cheapest card that fells; then damage per Fatigue.
        const better =
            !best ||
            (fells && !best.fells) ||
            (fells && best.fells && cost < Math.max(1, rulesOf(state, best.action)!.rules.fatigue)) ||
            (fells === best.fells && !fells && perFatigue > best.perFatigue);
        if (better) best = { action, next, perFatigue, fells };
    }
    return best;
}

/** Fatigue the fall still needs at the best damage per Fatigue on offer now. */
function fatigueToFell(state: ForagingState): number {
    const chop = bestChop(state);
    if (!chop) return Infinity;
    return Math.ceil(state.integrity / Math.max(1, chop.perFatigue));
}

const recover = (state: ForagingState) => legalActions(state).find((a) => rulesOf(state, a)!.rules.fatigue < 0) ?? null;

const feller: Policy = (state) => {
    const chop = bestChop(state);
    if (chop && (chop.next.result?.kind === "felled" || state.fatigue - rulesOf(state, chop.action)!.rules.fatigue >= 0)) {
        if (state.fatigue < rulesOf(state, chop.action)!.rules.fatigue + 1) return recover(state) ?? chop.action;
        return chop.action;
    }
    return recover(state) ?? { type: "walkAway" };
};

/**
 * Rules of thumb. Short of Fatigue to fell: chop. Otherwise the
 * play that's worth the most now, with growths about to leave first, Tap
 * first of all (it pays every turn after), and honey on fungus when there's
 * honey; when nothing pays now, a chop that builds toward the fall.
 */
const forager: Policy = (state) => {
    const actions = legalActions(state);
    const chop = bestChop(state);
    const reserve = fatigueToFell(state);
    const spare = state.fatigue - reserve;
    if (spare <= 0) {
        if (spare < 0 && state.fatigue <= reserve) {
            const rest = recover(state);
            if (rest) return rest;
        }
        return chop ? chop.action : (recover(state) ?? { type: "walkAway" });
    }

    const moves = new Map(previewGrowths(state.tree, treeProgress(state)).map((m) => [m.id, m]));
    const leaving = (id: TreeTarget) => {
        const move = moves.get(id as TreeGrowth);
        return !!move && move.clock === 1 && /Swarms|Runs off|flies off|closes|woodpecker comes/i.test(move.text);
    };

    let best: { action: ForagingAction; score: number } | null = null;
    for (const action of actions) {
        if (action.type !== "play" || isChop(state, action)) continue;
        const { rules } = rulesOf(state, action)!;
        if (rules.fatigue < 0) continue;
        const next = tryStep(state, action);
        if (!next) continue;
        // What it really costs (a hive's extra Fatigue too): still enough left to fell?
        if (!next.result && next.fatigue < fatigueToFell(next)) continue;
        let score = haulValue(next.haul) - haulValue(state.haul);
        const steps = rules.steps.map((s) => s.act);
        if (steps.includes("tap")) score += Math.min(state.resin, 4) * value("resin");
        if (steps.includes("honey")) score += value("amber-cap");
        if (steps.includes("smoke")) score += state.growths.beehive !== undefined && !state.smoked ? 6 : -1;
        if (steps.includes("watch") || steps.includes("rattle") || steps.includes("wrap")) score += 1;
        if (steps.includes("inspect")) score += 0.5;
        if (action.target && leaving(action.target)) score *= 2;
        // A harvest that isn't about to leave can wait a turn and be bigger.
        else if (steps.includes("harvest") && action.target && !["hollow", "ivy", "heart-rot"].includes(action.target)) score *= 0.6;
        if (action.target === "heart-rot") score += state.logs * 2;
        score /= Math.max(1, rules.fatigue);
        if (score > 0 && (!best || score > best.score)) best = { action, score };
    }
    // Ripening growths are worth waiting for: chop quietly if that's free.
    if (best && best.score >= 2) return best.action;
    if (chop) return chop.action;
    return best?.action ?? recover(state) ?? { type: "walkAway" };
};

function playOut(state: ForagingState, policy: Policy): ForagingState {
    for (let i = 0; i < MAX_STEPS && !state.result; i++) {
        const next = tryStep(state, policy(state));
        state = next ?? stepForaging(state, { type: "walkAway" });
    }
    return state.result ? state : stepForaging(state, { type: "walkAway" });
}

const GOAL_XP = arg("--goal") === "xp";
/** What the planner plays for: coins, or with `--goal xp` the Run's XP. */
const finalValue = (state: ForagingState) => (GOAL_XP ? (state.result?.xp ?? 0) : haulValue(state.haul));

let rolloutSeed = 1;
function planner(state: ForagingState): ForagingAction {
    const actions = legalActions(state);
    if (actions.length === 0) return { type: "walkAway" };
    let best: { action: ForagingAction; mean: number } | null = null;
    for (const action of [...actions, { type: "walkAway" } as ForagingAction]) {
        let total = 0;
        for (let r = 0; r < ROLLOUTS; r++) {
            // A fresh seed: the planner knows the odds, not the dice.
            const fresh = { ...structuredClone(state), seed: (rolloutSeed = (rolloutSeed * 48271) % 2147483647), draws: 0 };
            const next = tryStep(fresh, action);
            if (!next) {
                total = -Infinity;
                break;
            }
            total += finalValue(playOut(next, forager));
        }
        const mean = total / ROLLOUTS;
        if (!best || mean > best.mean) best = { action, mean };
    }
    return best!.action;
}

type Row = {
    hand: string;
    bot: string;
    species: string;
    felled: number;
    spent: number;
    turns: number;
    fatigueLeft: number;
    coins: number;
    standing: number;
    fall: number;
    xp: number;
    lost: number;
    items: Record<string, number>;
    plays: Record<string, number>;
    /** Turns each card could have been played. */
    playable: Record<string, number>;
    decisions: number;
};

function run(hand: HandDef, species: string, bot: string, policy: Policy): Row {
    const row: Row = { hand: hand.name, bot, species, felled: 0, spent: 0, turns: 0, fatigueLeft: 0, coins: 0, standing: 0, fall: 0, xp: 0, lost: 0, items: {}, plays: {}, playable: {}, decisions: 0 };
    const axe = axeStats(hand.axe);
    for (let seed = 1; seed <= SEEDS; seed++) {
        const tree = rollTree(seed * 7919, { [species]: CONTENT.trees[species]! });
        let state = newForagingState(tree, handCards(hand), { axe, fortune: 0 }, seed * 104729);
        let beforeFall = 0;
        for (let i = 0; i < MAX_STEPS && !state.result; i++) {
            row.decisions++;
            for (const card of state.hand) if (cantPlay(state, card) === null) row.playable[card.cardId.replace("forage.", "")] = (row.playable[card.cardId.replace("forage.", "")] ?? 0) + 1;
            const action = policy(state);
            const name = action.type === "play" ? state.hand.find((c) => c.inventoryId === action.inventoryId)!.cardId.replace("forage.", "") : "walk";
            const next = tryStep(state, action) ?? stepForaging(state, { type: "walkAway" });
            if (next.result?.kind !== "felled") beforeFall = haulValue(next.haul);
            row.plays[name] = (row.plays[name] ?? 0) + 1;
            state = next;
        }
        if (!state.result) state = stepForaging(state, { type: "walkAway" });
        const result = state.result!;
        const total = haulValue(state.haul);
        row.felled += result.kind === "felled" ? 1 : 0;
        row.spent += result.kind === "spent" ? 1 : 0;
        row.turns += result.turns;
        row.fatigueLeft += state.fatigue;
        row.coins += total;
        row.standing += result.kind === "felled" ? beforeFall : total;
        row.fall += result.kind === "felled" ? total - beforeFall : 0;
        row.xp += result.xp;
        row.lost += result.lost.reduce((sum, e) => sum + value(e.itemId) * e.quantity, 0);
        for (const [id, q] of Object.entries(state.haul)) row.items[id] = (row.items[id] ?? 0) + q * value(id);
    }
    return row;
}

const pad = (s: string | number, n: number) => String(s).padStart(n);
const fixed = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

const species = Object.keys(CONTENT.trees).filter((id) => !ONLY_TREE || id === ONLY_TREE);
const hands = HANDS.filter((h) => !ONLY_HAND || ONLY_HAND.split(",").includes(h.name));
const bots: [string, Policy][] = [["feller", feller], ["forager", forager], ...(PLANNER ? ([["planner", planner]] as [string, Policy][]) : [])];

console.log(`Foraging sim: ${SEEDS} trees per species, real trait rolls, Fortune 0, no meal. Coins are NPC sell value; per tree.${PLANNER ? ` Planner plays for ${GOAL_XP ? "XP" : "coins"}.` : ""}\n`);
console.log(`${"hand".padEnd(9)}${"bot".padEnd(9)}${"tree".padEnd(7)}${pad("fell%", 6)}${pad("spent", 6)}${pad("turns", 6)}${pad("fat", 5)}${pad("coins", 7)}${pad("stand", 7)}${pad("fall", 6)}${pad("c/turn", 7)}${pad("xp", 5)}${pad("xp/t", 6)}${pad("lost", 6)}  top value`);
const all: Row[] = [];
for (const hand of hands) {
    for (const [bot, policy] of bots) {
        for (const tree of species) {
            const row = run(hand, tree, bot, policy);
            all.push(row);
            const top = Object.entries(row.items)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([id, v]) => `${id} ${Math.round(v / SEEDS)}`)
                .join(", ");
            const n = SEEDS;
            console.log(
                `${hand.name.padEnd(9)}${bot.padEnd(9)}${tree.padEnd(7)}${pad(Math.round((100 * row.felled) / n), 6)}${pad(row.spent, 6)}${pad(fixed(row.turns / n), 6)}${pad(fixed(row.fatigueLeft / n), 5)}` +
                    `${pad(fixed(row.coins / n), 7)}${pad(fixed(row.standing / n), 7)}${pad(fixed(row.fall / n), 6)}${pad(fixed(row.coins / Math.max(1, row.turns)), 7)}${pad(Math.round(row.xp / n), 5)}${pad(fixed(row.xp / Math.max(1, row.turns)), 6)}${pad(fixed(row.lost / n), 6)}  ${top}`,
            );
        }
    }
    console.log("");
}

console.log("Mean over species, per tree:");
for (const hand of hands) {
    const line = bots
        .map(([bot]) => {
            const rows = all.filter((r) => r.hand === hand.name && r.bot === bot);
            const coins = rows.reduce((s, r) => s + r.coins, 0) / (rows.length * SEEDS);
            const turns = rows.reduce((s, r) => s + r.turns, 0) / (rows.length * SEEDS);
            const xp = rows.reduce((s, r) => s + r.xp, 0) / (rows.length * SEEDS);
            return `${bot} ${fixed(coins)}c ${Math.round(xp)}xp in ${fixed(turns)}t`;
        })
        .join("   ");
    console.log(`  ${hand.name.padEnd(9)} ${line}   (${hand.plan})`);
}

const top = PLANNER ? "planner" : "forager";
console.log(`\nCards the ${top} plays, share of plays (and of turns it could have):`);
for (const hand of hands) {
    const plays: Record<string, number> = {};
    const playable: Record<string, number> = {};
    let decisions = 0;
    for (const r of all.filter((r) => r.hand === hand.name && r.bot === top)) {
        for (const [id, n] of Object.entries(r.plays)) plays[id] = (plays[id] ?? 0) + n;
        for (const [id, n] of Object.entries(r.playable)) playable[id] = (playable[id] ?? 0) + n;
        decisions += r.decisions;
    }
    const total = Object.values(plays).reduce((s, n) => s + n, 0);
    const unused = hand.cards.filter((c) => !plays[c]);
    console.log(
        `  ${hand.name.padEnd(9)} ` +
            Object.entries(plays)
                .sort((a, b) => b[1] - a[1])
                .map(([id, n]) => `${id} ${Math.round((100 * n) / total)}%${id === "walk" ? "" : ` (${Math.round((100 * (playable[id] ?? 0)) / Math.max(1, decisions))}%)`}`)
                .join(", ") +
            (unused.length ? `   never: ${unused.join(", ")}` : ""),
    );
}
