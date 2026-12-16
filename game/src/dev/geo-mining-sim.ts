import { CONTENT, MINING } from "../content";
import { bandAt, caveReader, chunkKey, recordEdits, type CaveChunk, type ChunkChanges } from "../mining/cave-chunks";
import { CaveKnowledge, lampLight } from "../mining/cave-knowledge";
import { CAVE_EXIT, MiningRuleError, newCaveRun, packWeight, stepMining, type CavePoint, type CaveRunState, type MiningAction, type MiningStep } from "../mining/cave-run";

/**
 * Plays a few starter-kit Runs of the Depths in-process, no Worker: two bots
 * (a hauler that chases ore, a diver that goes straight down) on five cave
 * seeds each, and prints what each Run cost and paid, for the balance pass.
 * Each Run is a fresh cave. `npm run geo:mining-sim`; with DEBUG_STUCK=1 it
 * draws the map round a bot that's lost its way home.
 *
 * Kept small on purpose: 10 Runs. A trapped bot throws a rope up from where
 * it last landed, then digs up from a wall, which is cruder than a player.
 */
const SEEDS = [11, 22, 33, 44, 55];
const HAND = ["steady-strike", "echo-survey", "trace-the-vein", "long-drive", "trim-the-lamp"];
const SUPPLIES = { rope: 3, "lamp-oil": 3 };
const MAX_ACTIONS = 400;
const CAVE_ID = "the-depths";

type Bot = "hauler" | "diver";

type Tally = { digs: number; ropes: number; refuels: number; traces: number; fallHp: number; darkHp: number; exposureHp: number; rubbleHp: number; maxExposure: number; leftForRoom: number; stuck: boolean; escapeDigs: number };

function sim(bot: Bot, seed: number) {
    const cave = CONTENT.caves[CAVE_ID]!;
    const changes = new Map<string, ChunkChanges>();
    const cache = new Map<string, CaveChunk>();
    const reader = caveReader(cave, seed, (cx, cy) => changes.get(chunkKey(cx, cy)), cache);
    const knowledge = new CaveKnowledge(() => undefined);
    knowledge.learn(lampLight(reader, CAVE_EXIT).lit);

    const hand = HAND.map((cardId, i) => ({ inventoryId: `c${i}`, itemId: `card.${cardId}`, cardId, chargesLeft: 99 }));
    let state: CaveRunState = newCaveRun(CAVE_ID, { current: 100, max: 100 }, { pickTier: 1, hand, supplies: { ...SUPPLIES }, fortune: 0 }, seed);
    const startLight = state.light;
    const t: Tally = { digs: 0, ropes: 0, refuels: 0, traces: 0, fallHp: 0, darkHp: 0, exposureHp: 0, rubbleHp: 0, maxExposure: 0, leftForRoom: 0, stuck: false, escapeDigs: 0 };

    const tryStep = (action: MiningAction): MiningStep | null => {
        try {
            return stepMining(reader, state, action, knowledge);
        } catch (error) {
            if (error instanceof MiningRuleError) return null;
            throw error;
        }
    };
    let lastLanding: CavePoint | null = null;
    const tryStepAll = (action: MiningAction): MiningStep | null => {
        try {
            return stepMining(reader, state, action, { isKnown: () => true });
        } catch (error) {
            if (error instanceof MiningRuleError) return null;
            throw error;
        }
    };
    const act = (action: MiningAction): MiningStep | null => {
        const step = tryStep(action);
        if (!step) return null;
        if (step.falls.length) lastLanding = step.falls[step.falls.length - 1]!.to;
        for (const edited of recordEdits(cave, seed, step.edits, (cx, cy) => changes.get(chunkKey(cx, cy)), 0)) {
            changes.set(chunkKey(edited.cx, edited.cy), edited.changes);
            cache.set(chunkKey(edited.cx, edited.cy), edited.chunk);
        }
        knowledge.learn(step.seen);
        const before = state;
        state = step.state;
        const fall = step.falls.reduce((sum, f) => sum + f.damage, 0);
        t.fallHp += fall;
        if (step.play) {
            t.rubbleHp += step.play.hit;
            t.exposureHp += step.play.exposureHit;
            t.leftForRoom += step.play.leftForRoom.length;
        } else if (action.type === "move") {
            t.darkHp += Math.max(0, before.hp - state.hp - fall);
        }
        t.maxExposure = Math.max(t.maxExposure, state.exposure);
        return step;
    };
    const card = (cardId: string) => state.hand.find((c) => c.cardId === cardId)!.inventoryId;
    const play = (cardId: string, target?: CavePoint) => {
        const step = act({ type: "play", inventoryId: card(cardId), ...(target && { target }) });
        if (step?.play?.dug.length) t.digs++;
        return step;
    };
    const home = () => {
        if (state.x === CAVE_EXIT.x && state.y === CAVE_EXIT.y) return { light: 0, hp: 0 };
        const step = tryStep({ type: "move", ...CAVE_EXIT });
        return step ? { light: state.light - step.state.light, hp: state.hp - step.state.hp } : null;
    };
    const reach = (a: CavePoint, b: CavePoint) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
    const knownOre = (radius: number) => {
        const ores: CavePoint[] = [];
        for (let y = Math.max(0, state.y - radius); y <= state.y + radius; y++)
            for (let x = state.x - radius; x <= state.x + radius; x++) if (reader.tile(x, y) === "ore" && knowledge.isKnown(x, y)) ores.push({ x, y });
        return ores.sort((a, b) => reach(a, state) - reach(b, state));
    };
    const walkInto = (step: MiningStep | null) => {
        for (const tile of [...(step?.play?.dug ?? [])].reverse()) if (act({ type: "move", x: tile.x, y: tile.y })) return true;
        return false;
    };
    /** Rope the shaft above after a drop, while ropes last: the climb back gets cheap. */
    const ropeAfterDrop = (step: MiningStep | null) => {
        if (!step?.falls.length || (state.supplies.rope ?? 0) <= 0) return;
        const fall = step.falls[step.falls.length - 1]!;
        if (fall.to.y - fall.from.y < 3) return;
        if (act({ type: "build", supplyId: "rope", target: { x: state.x, y: state.y - 2 } })) t.ropes++;
    };

    const solid = (x: number, y: number) => MINING.tiles[reader.tile(x, y)].solid;
    /**
     * Cut off from the entrance: what a player would do. Against a wall, dig
     * a 1-wide shaft up into the rock and climb it (the walls hold you);
     * out in a cavern, walk to its nearest wall first.
     */
    const escapeStep = (): boolean => {
        // Back to where the last drop landed, and a rope thrown up the hole.
        if (lastLanding && (state.supplies.rope ?? 0) > 0) {
            const landing = lastLanding;
            lastLanding = null;
            if ((state.x === landing.x && state.y === landing.y) || act({ type: "move", ...landing })) {
                if (act({ type: "build", supplyId: "rope", target: { x: state.x, y: state.y - 2 } })) {
                    t.ropes++;
                    return true;
                }
            }
        }
        const { x, y } = state;
        const wall = solid(x - 1, y) ? -1 : solid(x + 1, y) ? 1 : 0;
        if (wall === 0) {
            for (let d = 1; d <= 16; d++) for (const dx of [-d, d]) if (solid(x + dx + Math.sign(dx), y) && act({ type: "move", x: x + dx, y })) return true;
            return false;
        }
        // The player is two tall: the tile over their head decides.
        if (!solid(x, y - 2)) {
            if (act({ type: "move", x, y: y - 1 })) return true;
            // Open above with nothing to grip: into the wall, to dig up from inside the rock.
            const into = play("steady-strike", { x: x + wall, y });
            return !!into && act({ type: "move", x: x + wall, y }) !== null;
        }
        const up = play("steady-strike", { x, y: y - 2 });
        if (!up) return false;
        t.escapeDigs++;
        for (const tile of [...up.play!.dug].sort((a, b) => a.y - b.y)) if (act({ type: "move", x: tile.x, y: tile.y })) return true;
        return false;
    };

    act({ type: "play", inventoryId: card("echo-survey") });
    const tried = new Set<string>();
    const traced = new Set<string>();
    let heading = 1;
    let along = 0;
    let turnedBack = 0;
    let goingHome = false;

    for (let i = 0; i < MAX_ACTIONS && !state.result; i++) {
        const back = home();
        const margin = 12;
        if (!back) {
            // No known way home: dig up and climb.
            t.stuck = true;
            if (process.env.DEBUG_STUCK) {
                const all = tryStepAll({ type: "move", ...CAVE_EXIT });
                console.log(`stuck ${bot} ${seed} at (${state.x},${state.y}) light ${state.light}; route if all known: ${all ? state.light - all.state.light : "none"}`);
                for (let y = state.y - 8; y <= state.y + 3; y++) {
                    let line = "";
                    for (let x = state.x - 12; x <= state.x + 12; x++) {
                        const tile = reader.tile(x, y);
                        const ch = x === state.x && y === state.y ? "@" : reader.fixture(x, y) ? "|" : tile === "air" ? "." : tile === "water" ? "~" : tile === "ore" ? "o" : tile === "bedrock" ? "B" : tile === "rubble" ? "%" : "#";
                        line += knowledge.isKnown(x, y) ? ch : ch === "." ? "," : ch === "#" ? " " : ch;
                    }
                    console.log("   " + line);
                }
            }
            if (!escapeStep()) break;
            continue;
        }
        if (goingHome || state.light - back.light < margin || packWeight(state) >= state.capacity - 2) {
            goingHome = true;
            if (state.x === CAVE_EXIT.x && state.y === CAVE_EXIT.y) {
                act({ type: "leave" });
                break;
            }
            if (!act({ type: "move", ...CAVE_EXIT })) break;
            continue;
        }
        if (state.light <= state.maxLight - 20 && (state.supplies["lamp-oil"] ?? 0) > 0) {
            if (play("trim-the-lamp")) t.refuels++;
            continue;
        }

        const ore = knownOre(bot === "hauler" ? 8 : 3).find((o) => !tried.has(`${o.x},${o.y}`));
        if (ore) {
            const key = `${ore.x},${ore.y}`;
            if (bot === "hauler" && !traced.has(key) && t.traces < 4) {
                traced.add(key);
                if (play("trace-the-vein", ore)) {
                    t.traces++;
                    continue;
                }
            }
            if ((ore.x === state.x || ore.y === state.y) && reach(ore, state) <= 2) {
                tried.add(key);
                const step = play("steady-strike", ore);
                if (step) walkInto(step);
                continue;
            }
            tried.add(key);
            for (const next of [{ x: ore.x - 1, y: ore.y }, { x: ore.x + 1, y: ore.y }, { x: ore.x, y: ore.y - 1 }, { x: ore.x, y: ore.y + 1 }]) {
                if (act({ type: "move", ...next })) {
                    tried.delete(key);
                    break;
                }
            }
            continue;
        }

        if (bot === "diver") {
            const step = play("long-drive", { x: state.x, y: state.y + 1 }) ?? play("steady-strike", { x: state.x, y: state.y + 1 });
            if (step) {
                ropeAfterDrop(step);
                if (step.falls.length === 0) walkInto(step);
                continue;
            }
            // Too hard below: step aside and try again.
            const side = play("steady-strike", { x: state.x + heading, y: state.y });
            if (!side || !walkInto(side)) {
                heading = -heading;
                if (++turnedBack > 6) break;
            }
            continue;
        }

        // Hauler: along twice, then down once, turning back at hard rock.
        const targets = along >= 2 ? [{ x: state.x, y: state.y + 1 }, { x: state.x + heading, y: state.y }] : [{ x: state.x + heading, y: state.y }, { x: state.x, y: state.y + 1 }];
        let dug: MiningStep | null = null;
        let down = false;
        for (const target of targets) {
            dug = play("steady-strike", target);
            if (dug) {
                down = target.y > state.y;
                break;
            }
        }
        if (!dug) {
            heading = -heading;
            if (++turnedBack > 6) break;
            for (let step = 4; step > 0; step--) if (act({ type: "move", x: state.x + heading * step, y: state.y })) break;
            continue;
        }
        along = down ? 0 : along + 1;
        if (dug.falls.length) ropeAfterDrop(dug);
        else walkInto(dug);
    }

    const bandIndex = cave.bands.indexOf(bandAt(cave, state.deepest));
    const haul = Object.entries(state.result?.haul.reduce<Record<string, number>>((all, e) => ({ ...all, [e.itemId]: e.quantity }), {}) ?? state.haul)
        .map(([id, q]) => `${q} ${id}`)
        .join(", ");
    const refuelled = t.refuels * 20;
    return {
        bot,
        seed,
        outcome: (state.result ? `${state.result.kind}${state.result.kind === "died" ? `:${state.result.reason}` : ""}` : "stuck") + (t.stuck ? "*" : ""),
        plays: state.plays,
        moved: state.moved,
        lightSpent: startLight + refuelled - state.light,
        deepest: state.deepest,
        band: bandIndex,
        hpLost: 100 - state.hp,
        hp: `fall ${t.fallHp} dark ${t.darkHp} exp ${t.exposureHp} rubble ${t.rubbleHp}`,
        maxExposure: t.maxExposure,
        pack: `${packWeight(state)}/${state.capacity}`,
        leftForRoom: t.leftForRoom,
        xp: state.xp,
        finds: state.finds.length,
        ropes: t.ropes,
        refuels: t.refuels,
        traces: t.traces,
        escapeDigs: t.escapeDigs,
        haul: haul || "nothing",
    };
}

const rows = (["hauler", "diver"] as Bot[]).flatMap((bot) => SEEDS.map((seed) => sim(bot, seed)));
console.log(`Starter kit, the Depths, pick tier 1, ${MINING.run.startLight} light, 3 lamp oil, 3 rope, 100 HP.\n`);
for (const row of rows) {
    console.log(
        `${row.bot.padEnd(6)} seed ${String(row.seed).padEnd(3)} ${row.outcome.padEnd(17)} plays ${String(row.plays).padStart(3)}  moved ${String(row.moved).padStart(3)}  light ${String(row.lightSpent).padStart(3)}  deepest ${String(row.deepest).padStart(3)} (band ${row.band})  ` +
            `hp -${row.hpLost} (${row.hp})  exposure ${row.maxExposure}  pack ${row.pack}  left ${row.leftForRoom}  xp ${row.xp}  finds ${row.finds}  ropes ${row.ropes}  oil ${row.refuels}  traces ${row.traces}  escape digs ${row.escapeDigs}`,
    );
    console.log(`       haul: ${row.haul}`);
}
