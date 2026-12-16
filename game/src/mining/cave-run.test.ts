import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT, MINING } from "../content";
import { SET_PIECE_LEGEND, type TileMaterial } from "../content/mining";
import { caveReader, type CaveReader, type Fixture } from "./cave-chunks";
import { abandonCave, CAVE_EXIT, MiningRuleError, newCaveRun, packWeight, stepMining as stepRules, type CaveRunState, type MiningAction, type MiningHandCard } from "./cave-run";
import { CaveKnowledge, torchLight, type KnownReader } from "./cave-knowledge";

const { light, fall } = MINING.run;

/** The player knows every tile: these tests are about moving and digging, not fog. */
const SEE_ALL: KnownReader = { isKnown: () => true };
const stepMining = (cave: CaveReader, state: CaveRunState, action: MiningAction, known = SEE_ALL) => stepRules(cave, state, action, known);

/** A cave drawn in the set-piece legend, its top-left at (0, 0); everything off the drawing is bedrock. */
function drawn(map: string, fixtures: [number, number, Fixture][] = [], deposit = "coal"): CaveReader {
    const rows = map
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    const placed = new Map(fixtures.map(([x, y, kind]) => [`${x},${y}`, kind]));
    return {
        tile: (x, y) => ((SET_PIECE_LEGEND as Record<string, string>)[rows[y]?.[x] ?? "B"] ?? "bedrock") as TileMaterial,
        fixture: (x, y) => placed.get(`${x},${y}`) ?? null,
        deposit: () => deposit,
        chunk: () => {
            throw new Error("not used");
        },
    };
}

const at = (x: number, y: number, overrides: Partial<CaveRunState> = {}): CaveRunState => ({
    ...newCaveRun("the-depths", { current: 50, max: 50 }),
    x,
    y,
    ...overrides,
});

/** How a Run ended, without its haul. */
const ending = (state: CaveRunState) => state.result && { kind: state.result.kind, reason: state.result.reason };

const refuses = (cave: CaveReader, state: CaveRunState, x: number, y: number, message: RegExp) =>
    assert.throws(() => stepMining(cave, state, { type: "move", x, y }), (error: unknown) => error instanceof MiningRuleError && message.test(error.message));

describe("cave Run movement", () => {
    it("walks across a floor, but can't climb a bare wall, not even a one-wide shaft", () => {
        const cave = drawn(`
            #.#####
            #.#####
            #.....#
            #.....#
            #######
        `);
        const across = stepMining(cave, at(1, 3), { type: "move", x: 5, y: 3 });
        assert.deepEqual(across.state, { ...at(5, 3), light: at(1, 3).light - 4 * light.move, moved: 4, deepest: 3 });
        assert.deepEqual(across.path, [{ x: 2, y: 3 }, { x: 3, y: 3 }, { x: 4, y: 3 }, { x: 5, y: 3 }]);

        refuses(cave, at(1, 3), 1, 2, /can't stand there/);
    });

    it("is two tiles tall: no way through a gap one tile high, nor up a ledge with no head room", () => {
        const low = drawn(`
            #.#####
            #.##..#
            #.....#
            #######
        `);
        refuses(low, at(1, 2), 3, 2, /can't stand there/);
        refuses(low, at(1, 2), 4, 2, /can't get there/);

        const ledge = drawn(`
            ..##
            ...#
            ..##
            ####
        `);
        const step = stepMining(ledge, at(0, 2), { type: "move", x: 1, y: 2 });
        assert.deepEqual([step.state.x, step.state.y], [1, 2]);
        refuses(ledge, at(1, 2), 2, 1, /can't stand there/);
    });

    it("grips a wall beside their feet, not one beside only their head", () => {
        // A dome: under its sloped roof, the rock is level with the head, not the feet.
        const dome = drawn(`
            ###.###
            ##...##
            #.....#
            #.....#
            #######
        `);
        refuses(dome, at(3, 3), 2, 2, /can't stand there/);
        const wall = stepMining(dome, at(3, 3), { type: "move", x: 1, y: 3 });
        assert.deepEqual([wall.state.x, wall.state.y], [1, 3]);
    });

    it("climbs a one-tile ledge", () => {
        const cave = drawn(`
            ......
            ......
            ...###
            ######
        `);
        const step = stepMining(cave, at(1, 2), { type: "move", x: 3, y: 1 });
        assert.deepEqual(step.path, [{ x: 2, y: 2 }, { x: 3, y: 1 }]);
        assert.equal(step.state.light, at(1, 2).light - 2 * light.move);
    });

    it("climbs a shaft only on a rope, at the same light a tile as walking", () => {
        const shaft = `
            #.#
            #.#
            #.#
            #.#
            ###
        `;
        refuses(drawn(shaft), at(1, 3), 1, 0, /can't stand there/);
        const roped = stepMining(drawn(shaft, [0, 1, 2, 3].map((y): [number, number, Fixture] => [1, y, "rope"])), at(1, 3), { type: "move", x: 1, y: 0 });
        assert.equal(at(1, 3).light - roped.state.light, 3 * light.move);
    });

    const cliff = (landing: string) =>
        drawn(`
            .......
            ###....
            ###....
            ###....
            ###....
            ###${landing}...
            #######
        `);

    it("drops off an edge for free, and a long fall costs HP", () => {
        const step = stepMining(cliff("."), at(2, 0), { type: "move", x: 3, y: 5 });
        const damage = (5 - fall.safeTiles) * fall.damagePerTile;
        assert.deepEqual(step.falls, [{ from: { x: 3, y: 0 }, to: { x: 3, y: 5 }, damage }]);
        assert.equal(step.state.hp, 50 - damage);
        assert.equal(step.state.light, at(2, 0).light - light.move, "the fall itself burns no light");
        assert.equal(step.state.deepest, 5);
    });

    it("lands in water unhurt", () => {
        const step = stepMining(cliff("~"), at(2, 0), { type: "move", x: 3, y: 5 });
        assert.equal(step.falls[0]?.damage, 0);
        assert.equal(step.state.hp, 50);
    });

    it("dies when a fall knocks them out, where they landed, losing what they carried", () => {
        const step = stepMining(cliff("."), at(2, 0, { hp: 5, haul: { coal: 3 }, xp: 8 }), { type: "move", x: 3, y: 5 });
        assert.deepEqual(ending(step.state), { kind: "died", reason: "knocked-out" });
        assert.equal(step.state.hp, 0);
        assert.deepEqual([step.state.x, step.state.y], [3, 5]);
        assert.deepEqual(step.state.result?.haul, []);
        assert.deepEqual(step.state.result?.lost, [{ itemId: "coal", quantity: 3 }]);
        assert.equal(step.state.result?.xp, 8, "the XP is kept");
    });

    it("refuses rock, thin air and the unreachable", () => {
        const cave = drawn(`
            #.#.##
            #...##
            ######
            ##.###
            ##.###
        `);
        refuses(cave, at(1, 1), 0, 0, /can't stand there/);
        refuses(cliff("."), at(2, 0), 5, 2, /can't stand there/);
        refuses(cave, at(1, 1), 1, 1, /already there/);
        refuses(cave, at(1, 1), 2, 4, /can't get there/);
    });

    it("feels their way past the end of the light, at HP a tile, lighting nothing new", () => {
        const cave = drawn(`
            #.....#
            #######
        `);
        const step = stepRules(cave, at(1, 0, { light: 2 * light.move }), { type: "move", x: 5, y: 0 }, knowing({ x: 2, y: 0 }, { x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 }));
        assert.equal(step.state.result, null, "running out of light doesn't end the Run");
        assert.equal(step.state.light, 0);
        assert.equal(step.state.hp, 50 - 2 * MINING.run.dark.hpPerTile);
        const dark = stepRules(cave, at(1, 0, { light: 0 }), { type: "move", x: 3, y: 0 }, knowing({ x: 2, y: 0 }, { x: 3, y: 0 }));
        assert.deepEqual(dark.seen, [{ x: 2, y: 0 }, { x: 3, y: 0 }], "the lamp is out: only the tiles walked");
        assert.throws(() => stepRules(cave, dark.state, { type: "move", x: 4, y: 0 }, knowing()), /haven't seen/);

        const dies = stepMining(cave, at(1, 0, { light: 0, hp: MINING.run.dark.hpPerTile }), { type: "move", x: 2, y: 0 });
        assert.deepEqual(ending(dies.state), { kind: "died", reason: "knocked-out" });
    });

    it("walks out only from the entrance, opening the finds; anywhere else there's no way out", () => {
        const cave = drawn(`
            #.....#
            #######
        `);
        assert.deepEqual(ending(stepMining(cave, at(CAVE_EXIT.x, CAVE_EXIT.y), { type: "leave" }).state), { kind: "walked", reason: "left" });
        assert.throws(() => stepMining(cave, at(3, 0), { type: "leave" }), /only way out is the entrance/);
    });

    it("gives up anywhere, the same as dying: haul and finds lost, XP kept", () => {
        const cave = drawn(`
            #.....#
            #######
        `);
        const step = stepMining(cave, at(3, 0, { haul: { coal: 2 }, xp: 4 }), { type: "give-up" });
        assert.deepEqual(ending(step.state), { kind: "died", reason: "gave-up" });
        assert.deepEqual(step.state.result?.lost, [{ itemId: "coal", quantity: 2 }]);
        assert.equal(step.state.result?.xp, 4);
        assert.throws(() => stepMining(cave, step.state, { type: "give-up" }), /left the cave/);
    });

    it("dies when the Run is abandoned, losing the haul and finds", () => {
        const left = abandonCave(at(3, 0, { haul: { coal: 2 }, finds: [{ itemId: "uncut-geode", band: 0 }], xp: 4 }));
        assert.deepEqual(ending(left), { kind: "died", reason: "abandoned" });
        assert.deepEqual(left.result?.lost, [{ itemId: "coal", quantity: 2 }, { itemId: "uncut-geode", quantity: 1 }]);
        assert.deepEqual(left.result?.opened, []);
        assert.equal(left.result?.xp, 4);
        assert.equal(abandonCave(left), left, "an ended Run stays as it ended");
    });

    it("takes each depth chest on the way down, once, opens it on walking out and leaves it behind on dying", () => {
        const cave = drawn(`
            #.....#
            #######
        `);
        const chests = CONTENT.caves["the-depths"]!.depthChests;
        const [first, second] = chests.map((chest) => chest.depth);
        const move: MiningAction = { type: "move", x: 2, y: 0 };
        const found = stepMining(cave, at(1, 0, { deepest: second! }), move).state;
        assert.deepEqual(found.chests, [first, second]);
        assert.equal(packWeight(found), 0);
        assert.deepEqual(stepMining(cave, found, { type: "move", x: 3, y: 0 }).state.chests, [first, second]);
        assert.deepEqual(stepMining(cave, at(1, 0, { deepest: second!, chestsTaken: [first!] }), move).state.chests, [second]);
        assert.deepEqual(stepMining(cave, at(1, 0, { deepest: first! - 1 }), move).state.chests, []);

        const walked = stepMining(cave, { ...found, ...CAVE_EXIT }, { type: "leave" }).state.result!;
        assert.deepEqual(walked.chests.map((chest) => chest.depth), [first, second]);
        assert.ok(walked.chests.every((chest) => chest.items.length > 0));
        const died = stepMining(cave, found, { type: "give-up" }).state.result!;
        assert.deepEqual([died.chests, died.lostChests], [[], [first, second]]);
    });

    it("starts with the setup's light", () => {
        const lamp = newCaveRun("the-depths", { current: 50, max: 50 }, { pickTier: null, hand: [], supplies: {}, fortune: 0, light: 260 });
        assert.deepEqual([lamp.light, lamp.maxLight], [260, 260]);
    });

    it("climbs down the entrance's ladder and into the chamber unhurt, and back up", () => {
        const depths = CONTENT.caves["the-depths"]!;
        const entrance = CONTENT.setPieces[depths.entrance]!;
        const cave = caveReader(depths, 12, () => undefined);
        const start = newCaveRun("the-depths", { current: 50, max: 50 });
        assert.deepEqual([start.x, start.y], [0, 0]);
        // On the entrance chamber's floor, by its left wall.
        const wall = entrance.rows[5]!.search(/[#o]/) - entrance.start!.x;
        const step = stepMining(cave, start, { type: "move", x: wall + 1, y: 5 });
        assert.deepEqual([step.state.x, step.state.y], [wall + 1, 5]);
        assert.ok(step.state.light < start.light);
        assert.equal(step.state.hp, start.hp, "going in costs no HP");
        const back = stepMining(cave, step.state, { type: "move", ...CAVE_EXIT });
        assert.equal(back.state.hp, start.hp);
        assert.deepEqual(ending(stepMining(cave, back.state, { type: "leave" }).state), { kind: "walked", reason: "left" });
    });
});

/** A drawn cave moved down `rows`, to put it in a deeper band. */
const deeper = (cave: CaveReader, rows: number): CaveReader => ({
    tile: (x, y) => cave.tile(x, y - rows),
    fixture: (x, y) => cave.fixture(x, y - rows),
    deposit: (x, y) => cave.deposit(x, y - rows),
    chunk: cave.chunk,
});

const inHand = (cardId: string, chargesLeft = 5): MiningHandCard => ({ inventoryId: `inv-${cardId}`, itemId: `card.${cardId}`, cardId, chargesLeft });

/** At (x, y) with a tier-1 pickaxe and the stand-in mining cards. */
const armed = (x: number, y: number, overrides: Partial<CaveRunState> = {}) =>
    at(x, y, { pickTier: 1, hand: [inHand("steady-strike"), inHand("breach"), inHand("sift-the-seam")], ...overrides });

const play = (cave: CaveReader, state: CaveRunState, cardId: string, target?: { x: number; y: number }, supplyId?: string) =>
    stepMining(cave, state, { type: "play", inventoryId: `inv-${cardId}`, ...(target && { target }), ...(supplyId && { supplyId }) });

const refusesPlay = (cave: CaveReader, state: CaveRunState, cardId: string, target: { x: number; y: number } | undefined, message: RegExp, supplyId?: string) =>
    assert.throws(() => play(cave, state, cardId, target, supplyId), (error: unknown) => error instanceof MiningRuleError && message.test(error.message));

const rules = (cardId: string) => CONTENT.miningCards[cardId]!;

describe("cave Run card plays", () => {
    it("picks a tunnel for the card's light and a charge through any rock, stopping at ore too tough for the pickaxe", () => {
        const cave = drawn(`
            B.##B
            BBBBB
        `);
        const step = play(cave, armed(1, 0), "steady-strike", { x: 3, y: 0 });
        assert.deepEqual(step.play?.dug, [
            { x: 2, y: 0, tile: "rock" },
            { x: 3, y: 0, tile: "rock" },
        ]);
        assert.deepEqual(step.edits, [
            { x: 2, y: 0, tile: "air" },
            { x: 3, y: 0, tile: "air" },
        ]);
        assert.equal(step.state.light, armed(1, 0).light - rules("steady-strike").light);
        assert.equal(step.state.hand[0]?.chargesLeft, 4);
        assert.equal(step.state.plays, 1);

        // Gold, a tier-2 ore, down in the Warm galleries.
        const gold = deeper(
            drawn(
                `
            B.o#B
            BBBBB
        `,
                [],
                "gold-ore",
            ),
            40,
        );
        refusesPlay(gold, armed(1, 40), "steady-strike", { x: 3, y: 40 }, /needs a tier 2 pickaxe/);
        assert.deepEqual(
            play(gold, armed(1, 40, { pickTier: 2 }), "steady-strike", { x: 3, y: 40 }).play?.dug.map((tile) => tile.tile),
            ["ore", "rock"],
        );
    });

    it("refuses without a pickaxe, off a straight line, out of reach, short of light, faded, or not in hand", () => {
        const cave = drawn(`
            B.##B
            B###B
            BBBBB
        `);
        refusesPlay(cave, armed(1, 0, { pickTier: null }), "steady-strike", { x: 3, y: 0 }, /need a pickaxe/);
        refusesPlay(cave, armed(1, 0), "steady-strike", { x: 3, y: 1 }, /no explored, safe way/);
        refusesPlay(cave, armed(1, 0), "steady-strike", undefined, /Pick where/);
        refusesPlay(cave, armed(1, 0), "sift-the-seam", { x: 3, y: 0 }, /no explored, safe way/);
        refusesPlay(cave, armed(1, 0, { light: rules("steady-strike").light - 1 }), "steady-strike", { x: 3, y: 0 }, /lamp is too low/);
        refusesPlay(cave, armed(1, 0, { hand: [inHand("steady-strike", 0)] }), "steady-strike", { x: 3, y: 0 }, /faded/);
        refusesPlay(cave, armed(1, 0, { hand: [] }), "steady-strike", { x: 3, y: 0 }, /isn't in your hand/);
    });

    it("walks up to a tile out of reach first, as one step: a tunnel starts right beside it", () => {
        const cave = drawn(`
            #......##
            #......##
            #########
        `);
        const start = armed(1, 1);
        const step = play(cave, start, "steady-strike", { x: 7, y: 1 });
        assert.deepEqual(step.path, [2, 3, 4, 5, 6].map((x) => ({ x, y: 1 })));
        assert.deepEqual(new Set(step.play?.dug.map(({ x, y }) => `${x},${y}`)), new Set(["7,1", "8,1", "7,0", "8,0"]));
        assert.equal(step.state.light, start.light - 5 * light.move - rules("steady-strike").light);
        assert.equal(step.state.plays, 1);
        assert.equal(step.state.moved, 5);

        // A head-high tile off their line, and one range-1 tile, the same way.
        assert.deepEqual(play(cave, start, "sift-the-seam", { x: 7, y: 0 }).path.at(-1), { x: 6, y: 1 });
        // The floor over there: dug from on top of it.
        const floor = play(cave, start, "steady-strike", { x: 4, y: 2 });
        assert.deepEqual(floor.path.at(-1), { x: 4, y: 1 });
        assert.deepEqual(floor.play?.dug, [{ x: 4, y: 2, tile: "rock" }]);
        // In reach already: no walk.
        assert.deepEqual(play(cave, armed(5, 1), "steady-strike", { x: 7, y: 1 }).path, []);
    });

    it("reads far ore it knows, walking up to it, and keeps what it lit on the way", () => {
        const cave = drawn(`
            #..........###
            #..........ooo
            ##############
        `);
        const seen = new Set<string>();
        for (let x = 0; x <= 11; x++) for (let y = 0; y <= 2; y++) seen.add(`${x},${y}`);
        const known: KnownReader = { isKnown: (x, y) => seen.has(`${x},${y}`) };
        const step = stepMining(cave, at(1, 1, { hand: [inHand("trace-the-vein")] }), { type: "play", inventoryId: "inv-trace-the-vein", target: { x: 11, y: 1 } }, known);
        assert.ok(step.path.length > 0);
        assert.deepEqual(step.play?.revealed, [{ x: 11, y: 1 }, { x: 12, y: 1 }, { x: 13, y: 1 }]);
        assert.ok(step.seen.some(({ x, y }) => x === 4 && y === 1));
    });

    it("never walks a card's player through the dark, not even to ore they can see", () => {
        const hall = drawn(`
            #.......oo
            #.......oo
            ##########
        `);
        const aim = { type: "play", inventoryId: "inv-steady-strike", target: { x: 8, y: 1 } } as const;
        const refuses = (cave: CaveReader, state: CaveRunState, action: MiningAction, isKnown: KnownReader["isKnown"]) =>
            assert.throws(() => stepMining(cave, state, action, { isKnown }), (error: unknown) => error instanceof MiningRuleError && /no explored, safe way/.test(error.message));
        // Known at both ends, dark between; and floor known but not the head room.
        refuses(hall, armed(1, 1), aim, (x) => x < 4 || x > 5);
        refuses(hall, armed(1, 1), aim, (x, y) => x < 4 || x > 5 || y === 1);
        assert.ok(stepMining(hall, armed(1, 1), aim, SEE_ALL).play);

        // A harmless drop, but its middle is unexplored.
        const drop = drawn(`
            #..####
            #..####
            ##.####
            ##.####
            ##.oo##
            #######
        `);
        const down = { type: "play", inventoryId: "inv-sift-the-seam", target: { x: 3, y: 4 } } as const;
        refuses(drop, armed(1, 1), down, (x, y) => !(x === 2 && y === 2));
        assert.deepEqual(stepMining(drop, armed(1, 1), down, SEE_ALL).state.y, 4);
    });

    it("refuses a far tile it can't walk up to: no way, unseen, a fall that hurts, too far, or too little light", () => {
        const walled = drawn(`
            #..#..##
            #..#..##
            ########
        `);
        refusesPlay(walled, armed(1, 1), "steady-strike", { x: 6, y: 1 }, /no explored, safe way/);

        const hall = drawn(`
            #......##
            #......##
            #########
        `);
        const far = { type: "play", inventoryId: "inv-steady-strike", target: { x: 7, y: 1 } } as const;
        const refusesStep = (cave: CaveReader, state: CaveRunState, known: KnownReader, message: RegExp) =>
            assert.throws(() => stepMining(cave, state, far, known), (error: unknown) => error instanceof MiningRuleError && message.test(error.message));
        refusesStep(hall, armed(1, 1), { isKnown: (x) => x < 7 }, /haven't seen/);
        refusesStep(hall, armed(1, 1), { isKnown: (x) => x < 3 || x === 7 }, /no explored, safe way/);
        // A light short of the walk and the card.
        const needed = 5 * light.move + rules("steady-strike").light;
        refusesPlay(hall, armed(1, 1, { light: needed - 4 }), "steady-strike", { x: 7, y: 1 }, /too low to walk over/);
        assert.equal(play(hall, armed(1, 1, { light: needed }), "steady-strike", { x: 7, y: 1 }).state.light, 0);
        // Walked up to, but nothing gives way: refused whole.
        refusesPlay(hall, armed(1, 1), "sift-the-seam", { x: 6, y: 0 }, /Nothing there gives way/);

        const deep = fall.safeTiles + 3;
        const pit = drawn(["#..#####", "#...####", ...Array.from({ length: deep }, () => "###.####"), "########"].join("\n"));
        refusesPlay(pit, armed(1, 1), "sift-the-seam", { x: 4, y: deep + 1 }, /no explored, safe way/);

        const long = MINING.run.walkUp.tiles + 4;
        const row = `#${".".repeat(long)}##`;
        refusesPlay(drawn([row, row, "#".repeat(long + 3)].join("\n")), armed(1, 1), "steady-strike", { x: long + 1, y: 1 }, /no explored, safe way/);
    });

    it("carries on when a play spends the last of the light, with no light for the next", () => {
        const cave = drawn(`
            B.##B
            BBBBB
        `);
        const step = play(cave, armed(1, 0, { light: rules("steady-strike").light }), "steady-strike", { x: 3, y: 0 });
        assert.equal(step.state.result, null);
        assert.equal(step.state.light, 0);
        refusesPlay(cave, step.state, "steady-strike", { x: 4, y: 0 }, /lamp is too low/);
    });

    it("blows a radius with the packed charge: demolition takes the ore with it, precision leaves it; bedrock stands", () => {
        const cave = drawn(`
            BBBBBBB
            BBBBBBB
            BBo.oBB
            BB#.#BB
            BBo#oBB
            BBBBBBB
            BBBBBBB
        `);
        const supplies = { "demolition-charge": 2, "precision-charge": 1 };
        refusesPlay(cave, armed(3, 3, { supplies }), "breach", { x: 3, y: 3 }, /Pick which charge/);
        refusesPlay(cave, armed(3, 3), "breach", { x: 3, y: 3 }, /haven't packed a charge/);

        const loud = play(cave, armed(3, 3, { supplies }), "breach", { x: 3, y: 3 }, "demolition-charge");
        assert.equal(loud.play?.dug.length, 7);
        assert.equal(loud.play?.used, "demolition-charge");
        assert.deepEqual(loud.state.supplies, { "demolition-charge": 1, "precision-charge": 1 });
        // The floor went with it: they drop a tile, onto the bedrock.
        assert.deepEqual(loud.falls, [{ from: { x: 3, y: 3 }, to: { x: 3, y: 4 }, damage: 0 }]);

        const careful = play(cave, armed(3, 3, { supplies }), "breach", { x: 3, y: 3 }, "precision-charge");
        assert.deepEqual(new Set(careful.play?.dug.map((tile) => tile.tile)), new Set(["rock"]));
        assert.equal(careful.play?.dug.length, 3);
    });

    it("drops the player when the floor is dug out, and rubble from above falls on them", () => {
        const cave = drawn(`
            B#r#B
            B###B
            B###B
            B...B
            B...B
            B###B
            B###B
            BBBBB
        `);
        // Up from the head, down from the feet.
        const up = play(cave, armed(2, 4), "steady-strike", { x: 2, y: 1 });
        assert.deepEqual(up.play?.moves, [{ from: { x: 2, y: 0 }, to: { x: 2, y: 2 }, tile: "rubble" }]);
        assert.equal(up.play?.hit, MINING.run.physics.hit);
        assert.equal(up.state.hp, 50 - MINING.run.physics.hit);
        assert.ok(up.state.unsettled.length > 0, "what moved is looked at again next tick");
        assert.deepEqual(new Set(up.edits.map((edit) => `${edit.x},${edit.y}:${edit.tile}`)), new Set(["2,0:air", "2,1:air", "2,2:rubble"]));

        const down = play(cave, armed(2, 4), "steady-strike", { x: 2, y: 6 });
        assert.deepEqual(down.falls, [{ from: { x: 2, y: 4 }, to: { x: 2, y: 6 }, damage: 0 }]);
        assert.deepEqual([down.state.x, down.state.y, down.state.deepest], [2, 6, 6]);
    });

    it("drops the player through a floor dug out in a narrow shaft, the walls beside them no help", () => {
        const cave = drawn(`
            B#.#B
            B###B
            B###B
            BBBBB
        `);
        const down = play(cave, armed(2, 0), "steady-strike", { x: 2, y: 2 });
        assert.deepEqual(down.falls, [{ from: { x: 2, y: 0 }, to: { x: 2, y: 2 }, damage: 0 }]);
        assert.deepEqual([down.state.x, down.state.y], [2, 2]);
    });

    it("builds exposure in a hot band up to the max, where every play hurts, and eases it off in a safe one", () => {
        const strip = drawn(`
            B.###
            BBBBB
        `);
        const warm = deeper(strip, 40);
        const gained = CONTENT.caves["the-depths"]!.bands.find((band) => band.fromDepth === 40)!.exposure;
        assert.ok(gained > 0);
        const hot = play(warm, armed(1, 40), "steady-strike", { x: 3, y: 40 });
        assert.equal(hot.state.exposure, gained);
        assert.equal(hot.play?.exposure, gained);

        const { max, recover, hpAtMax } = MINING.run.exposure;
        const worn = play(warm, armed(1, 40, { exposure: max - 1 }), "steady-strike", { x: 3, y: 40 });
        assert.equal(worn.state.result, null);
        assert.equal(worn.state.exposure, max, "it stops at the max");
        assert.equal(worn.play?.exposureHit, hpAtMax);
        assert.equal(worn.state.hp, 50 - hpAtMax);
        assert.deepEqual(ending(play(warm, armed(1, 40, { exposure: max, hp: hpAtMax }), "steady-strike", { x: 3, y: 40 }).state), { kind: "died", reason: "knocked-out" });

        const cool = play(strip, armed(1, 0, { exposure: 5 }), "steady-strike", { x: 3, y: 0 });
        assert.equal(cool.state.exposure, 5 - recover);
    });
});

/** Knowing only these tiles (and the bedrock above the cave). */
function knowing(...points: { x: number; y: number }[]): CaveKnowledge {
    const known = new CaveKnowledge(() => undefined);
    known.learn(points);
    return known;
}

const has = (points: { x: number; y: number }[], x: number, y: number) => points.some((point) => point.x === x && point.y === y);

describe("cave Run fog", () => {
    it("moves only to known tiles, standing only on known tiles, and lights the way", () => {
        const cave = drawn(`
            #......#
            ########
        `);
        assert.throws(() => stepRules(cave, at(1, 0), { type: "move", x: 5, y: 0 }, knowing({ x: 2, y: 0 })), /haven't seen that far/);
        assert.throws(() => stepRules(cave, at(1, 0), { type: "move", x: 3, y: 0 }, knowing({ x: 3, y: 0 })), /can't get there/);

        const step = stepRules(cave, at(1, 0), { type: "move", x: 3, y: 0 }, knowing({ x: 2, y: 0 }, { x: 3, y: 0 }));
        assert.deepEqual(step.state, { ...at(3, 0), light: at(1, 0).light - 2 * light.move, moved: 2 });
        assert.ok(has(step.seen, 6, 0) && has(step.seen, 7, 0) && has(step.seen, 5, 1), "the lamp lights the floor and walls ahead");
        assert.deepEqual(stepRules(cave, at(CAVE_EXIT.x, CAVE_EXIT.y), { type: "leave" }, knowing()).seen, []);
    });

    it("lights what a play digs open, from where the player ends up", () => {
        const cave = drawn(`
            .##..#
            ######
        `);
        const step = stepRules(cave, armed(0, 0), { type: "play", inventoryId: "inv-steady-strike", target: { x: 2, y: 0 } }, knowing());
        assert.ok(has(step.seen, 1, 0) && has(step.seen, 2, 0), "what it broke");
        assert.ok(has(step.seen, 4, 0) && has(step.seen, 5, 0), "and the space it opened onto");
    });
});

describe("cave Run prospecting", () => {
    const prospector = (x: number, y: number, overrides: Partial<CaveRunState> = {}) =>
        at(x, y, { hand: [inHand("echo-survey"), inHand("trace-the-vein"), inHand("sample-core")], ...overrides });
    const prospect = (cave: CaveReader, state: CaveRunState, cardId: string, known: KnownReader, target?: { x: number; y: number }) =>
        stepRules(cave, state, { type: "play", inventoryId: `inv-${cardId}`, ...(target && { target }) }, known);

    it("Echo Survey shows open space through rock, not the rock, around the player", () => {
        const cave = drawn(`
            .##########
            ###########
            ####...####
            ###########
        `);
        const step = prospect(cave, prospector(0, 0), "echo-survey", knowing());
        assert.deepEqual(step.play?.revealed, [
            { x: 4, y: 2 },
            { x: 5, y: 2 },
            { x: 6, y: 2 },
        ]);
        assert.ok(has(step.seen, 5, 2));
        assert.ok(!has(step.seen, 3, 2), "the rock round it stays dark");
        assert.equal(step.state.light, prospector(0, 0).light - rules("echo-survey").light);
        assert.equal(step.play?.dug.length, 0);
    });

    it("Trace the Vein follows the ore joined to a seen ore or a glint, across and down", () => {
        const cave = drawn(`
            .#####
            oo####
            #ooo##
            #####o
        `);
        const step = prospect(cave, prospector(0, 0), "trace-the-vein", knowing(), { x: 0, y: 1 });
        assert.deepEqual(step.play?.revealed, [
            { x: 0, y: 1 },
            { x: 1, y: 1 },
            { x: 1, y: 2 },
            { x: 2, y: 2 },
            { x: 3, y: 2 },
        ]);
        assert.throws(() => prospect(cave, prospector(0, 0), "trace-the-vein", knowing(), { x: 2, y: 1 }), /ore you can see, or a glint/);
    });

    it("Trace the Vein needs the ore known when it's past the lamp", () => {
        const cave = drawn(`
            .######
            #######
            #######
            #######
            #######
            ######o
        `);
        const far = { x: 6, y: 5 };
        assert.throws(() => prospect(cave, prospector(0, 0), "trace-the-vein", knowing(), far), /ore you can see, or a glint/);
        assert.deepEqual(prospect(cave, prospector(0, 0), "trace-the-vein", knowing(far), far).play?.revealed, [far]);
    });

    it("Sample Core shows every tile in a column under a tile next to the player", () => {
        const cave = drawn(`
            .###
            #o##
            ####
        `);
        const step = prospect(cave, prospector(0, 0), "sample-core", knowing(), { x: 1, y: 1 });
        const { footprint } = rules("sample-core");
        assert.equal(footprint.shape, "column");
        const length = footprint.shape === "column" ? footprint.length : 0;
        assert.deepEqual(
            step.play?.revealed,
            Array.from({ length }, (_, i) => ({ x: 1, y: 1 + i })),
        );
    });
});

describe("cave Run loot", () => {
    const depths = CONTENT.caves["the-depths"]!;
    const upper = depths.bands[0]!;
    const coal = upper.deposits.find((entry) => entry.itemId === "coal")!;
    const geode = upper.finds[0]!;
    const itemsOf = (pools: typeof geode.opens) => new Set(pools.flatMap((pool) => pool.entries.map((entry) => entry.itemId)));
    // `drawn` caves hold coal in every ore tile.
    const vein = drawn(`
        .oo#B
        BBBBB
    `);

    it("mines ore into the haul, rolled from its band, and records the deposit to regrow", () => {
        const step = play(vein, armed(0, 0), "steady-strike", { x: 2, y: 0 });
        assert.deepEqual(step.play?.dug.map((tile) => tile.tile), ["ore", "ore"]);
        assert.deepEqual(step.play?.mined.map(({ x, y, itemId }) => [x, y, itemId]), [[1, 0, "coal"], [2, 0, "coal"]]);
        const total = step.play!.mined.reduce((sum, entry) => sum + entry.quantity, 0);
        assert.ok(total >= 2 * coal.quantity.min && total <= 2 * coal.quantity.max);
        assert.deepEqual(step.state.haul, { coal: total });
        assert.deepEqual(step.edits, [1, 2].map((x) => ({ x, y: 0, tile: "air", regrowHours: MINING.run.regrowHours })));
        assert.ok(step.state.draws > 0, "the dice moved on");
        assert.equal(step.state.xp, 2 * coal.xp, "Mining XP for each ore tile, whatever the roll");
        assert.equal(abandonCave(step.state).result?.xp, 2 * coal.xp, "kept on dying");
    });

    it("adds the deposit again for each 100 Mining Fortune", () => {
        for (let seed = 1; seed <= 20; seed++) {
            const step = play(vein, armed(0, 0, { fortune: 100, seed }), "steady-strike", { x: 1, y: 0 });
            const { quantity } = step.play!.mined[0]!;
            assert.ok(quantity % 2 === 0 && quantity >= 2 * coal.quantity.min && quantity <= 2 * coal.quantity.max, `seed ${seed}: ${quantity}`);
        }
    });

    it("leaves ore in the rock with no room in the pack, digging on past it, and says so when that's all there was", () => {
        const cave = drawn(`
            .o#B
            BBBB
        `);
        const full = { capacity: 5, haul: { coal: 5 } };
        const step = play(cave, armed(0, 0, full), "steady-strike", { x: 2, y: 0 });
        assert.deepEqual(step.play?.dug, [{ x: 2, y: 0, tile: "rock" }]);
        assert.deepEqual(step.play?.leftForRoom, [{ x: 1, y: 0 }]);
        assert.deepEqual(step.state.haul, { coal: 5 });
        refusesPlay(vein, armed(0, 0, full), "steady-strike", { x: 2, y: 0 }, /pack is full/);

        // One more fits, so the whole roll goes in, past capacity.
        const room = play(cave, armed(0, 0, { capacity: 5, haul: { coal: 4 } }), "steady-strike", { x: 1, y: 0 });
        assert.equal(room.play?.mined.length, 1);
        assert.ok(packWeight(room.state) >= 5);
    });

    it("carries what the setup's capacity allows", () => {
        assert.equal(newCaveRun("the-depths", { current: 50, max: 50 }).capacity, MINING.run.pack.capacity);
        assert.equal(newCaveRun("the-depths", { current: 50, max: 50 }, { pickTier: 1, hand: [], supplies: {}, fortune: 0, capacity: 55 }).capacity, 55);
    });

    it("weighs the haul and the finds by each item's weight", () => {
        const weight = (itemId: string) => {
            const item = CONTENT.items[itemId];
            return item?.kind === "material" ? (item.weight ?? 1) : 1;
        };
        const state = at(0, 0, { haul: { coal: 3, "iron-ore": 2 }, finds: [{ itemId: "uncut-geode", band: 0 }] });
        assert.equal(packWeight(state), 3 * weight("coal") + 2 * weight("iron-ore") + weight("uncut-geode"));
        assert.ok(weight("uncut-geode") > weight("coal"), "a geode is heavy");
    });

    it("turns up the band's finds now and then while mining ore", () => {
        const finds = [];
        for (let seed = 1; seed <= 100; seed++) {
            const step = play(vein, armed(0, 0, { seed }), "steady-strike", { x: 1, y: 0 });
            assert.deepEqual(step.play?.found, step.state.finds.map((find) => find.itemId));
            finds.push(...step.state.finds);
        }
        assert.ok(finds.length > 0, "200 ore tiles at 3% each: some geodes");
        assert.ok(finds.every((find) => find.itemId === geode.itemId && find.band === 0));
    });

    it("opens the finds on walking out, with the whole haul", () => {
        const carrying = { haul: { coal: 4 }, finds: [{ itemId: "uncut-geode", band: 0 }, { itemId: "uncut-geode", band: 0 }] };
        const walked = stepMining(vein, at(CAVE_EXIT.x, CAVE_EXIT.y, carrying), { type: "leave" }).state.result!;
        assert.deepEqual(walked.haul, [{ itemId: "coal", quantity: 4 }]);
        assert.deepEqual(walked.lost, []);
        assert.equal(walked.opened.length, 2);
        for (const find of walked.opened) {
            assert.equal(find.itemId, "uncut-geode");
            assert.ok(find.items.length > 0 && find.items.every((item) => itemsOf(geode.opens).has(item.itemId)));
        }
    });

    it("drops haul, then finds, for free", () => {
        const state = at(0, 0, { haul: { coal: 3 }, finds: [{ itemId: "uncut-geode", band: 0 }] });
        const drop = (itemId: string, quantity: number, from = state) => stepMining(vein, from, { type: "drop", itemId, quantity }).state;
        assert.deepEqual(drop("coal", 2).haul, { coal: 1 });
        assert.deepEqual(drop("coal", 3).haul, {});
        assert.deepEqual(drop("uncut-geode", 1).finds, []);
        assert.equal(drop("coal", 2).light, state.light);
        assert.throws(() => drop("coal", 4), /aren't carrying that many/);
        assert.throws(() => drop("ruby", 1), /aren't carrying that many/);
        assert.throws(() => drop("coal", 0), /at least one/);
    });
});

describe("cave Run starter cards", () => {
    const holding = (x: number, y: number, cardIds: string[], overrides: Partial<CaveRunState> = {}) => at(x, y, { pickTier: 1, hand: cardIds.map((id) => inHand(id)), ...overrides });

    it("pries only the ore out of the wall, leaving the rock standing and not stopping at it", () => {
        const cave = drawn(`
            B#o#B
            B.o#B
            B#oBB
            BBBBB
        `);
        const step = play(cave, holding(1, 1, ["pry-the-seam"]), "pry-the-seam", { x: 2, y: 1 });
        assert.deepEqual(step.play?.dug, [0, 1, 2].map((y) => ({ x: 2, y, tile: "ore" })));
        assert.equal(step.play?.mined.length, 3);
        assert.ok(step.edits.every((edit) => edit.x === 2), "the rock round the seam is untouched");

        const bare = drawn(`
            B###B
            B.##B
            BBBBB
        `);
        refusesPlay(bare, holding(1, 1, ["pry-the-seam"]), "pry-the-seam", { x: 2, y: 1 }, /Nothing there gives way/);
    });

    it("sifts one tile with the card's Mining Fortune on top of the player's", () => {
        const vein = drawn(`
            .o#B
            BBBB
        `);
        const { fortune } = rules("sift-the-seam");
        assert.ok(fortune > 0);
        for (let seed = 1; seed <= 20; seed++) {
            const plain = play(vein, holding(0, 0, ["steady-strike"], { seed }), "steady-strike", { x: 1, y: 0 }).play!.mined[0]!.quantity;
            const sifted = play(vein, holding(0, 0, ["sift-the-seam"], { seed }), "sift-the-seam", { x: 1, y: 0 }).play!;
            assert.equal(sifted.dug.length, 1, "one tile, not a tunnel");
            assert.ok(sifted.mined[0]!.quantity >= Math.floor(plain * (1 + fortune / 100)), `seed ${seed}`);
        }
    });

    it("brings the rock down as rubble that falls, leaving the ore up there", () => {
        const cave = drawn(`
            B#####B
            B##o##B
            B#####B
            B.....B
            BBBBBBB
        `);
        const step = play(cave, holding(1, 3, ["bring-down-the-roof"]), "bring-down-the-roof", { x: 3, y: 1 });
        assert.equal(step.play?.leaves, "rubble");
        assert.equal(step.play?.dug.length, 8);
        assert.ok(step.play?.dug.every((tile) => tile.tile === "rock"));
        assert.deepEqual(step.play?.mined, [], "the ore stays put");
        assert.deepEqual(step.state.haul, {});
        assert.ok(step.play!.moves.some((move) => move.tile === "rubble" && move.to.y === 3), "the rubble falls to the floor");
        assert.ok(step.edits.some((edit) => edit.x === 3 && edit.y === 3 && edit.tile === "rubble"));
        assert.equal(step.state.hp, 50, "it fell beside the player, not on them");
    });

    it("catches its breath after the play's own exposure tick, never below none", () => {
        const strip = drawn(`
            B.###
            BBBBB
        `);
        const { ease } = rules("catch-your-breath");
        const gained = CONTENT.caves["the-depths"]!.bands.find((band) => band.fromDepth === 40)!.exposure;
        const hot = play(deeper(strip, 40), holding(1, 40, ["catch-your-breath"], { exposure: 30 }), "catch-your-breath");
        assert.equal(hot.state.exposure, 30 + gained - ease);
        assert.equal(hot.play?.exposure, gained - ease);
        assert.equal(play(strip, holding(1, 0, ["catch-your-breath"], { exposure: 3 }), "catch-your-breath").state.exposure, 0);
    });

    it("trims the lamp with packed fuel, up to full", () => {
        const strip = drawn(`
            B.###
            BBBBB
        `);
        const oil = CONTENT.items["lamp-oil"];
        assert.ok(oil?.kind === "consumable" && oil.supply?.kind === "fuel");
        const low = holding(1, 0, ["trim-the-lamp"], { light: 50, supplies: { "lamp-oil": 2 } });
        const step = play(strip, low, "trim-the-lamp");
        assert.equal(step.state.light, 50 + oil.supply.light);
        assert.deepEqual(step.state.supplies, { "lamp-oil": 1 });
        const nearlyFull = { ...low, light: low.maxLight - 1 };
        assert.equal(play(strip, nearlyFull, "trim-the-lamp").state.light, low.maxLight);
        refusesPlay(strip, { ...low, supplies: {} }, "trim-the-lamp", undefined, /haven't packed a fuel/);
    });
});

describe("cave Run transport", () => {
    const build = (cave: CaveReader, state: CaveRunState, supplyId: string, target: { x: number; y: number }, known = SEE_ALL) =>
        stepMining(cave, state, { type: "build", supplyId, target }, known);
    const refusesBuild = (cave: CaveReader, state: CaveRunState, supplyId: string, target: { x: number; y: number }, message: RegExp) =>
        assert.throws(() => build(cave, state, supplyId, target), (error: unknown) => error instanceof MiningRuleError && message.test(error.message));
    const railLength = (CONTENT.items["minecart-rail"] as { supply: { length: number } }).supply.length;

    it("lays track from the player's tile along the floor, a step up or down at a time, as a turn", () => {
        const cave = drawn(`
            BBBBBBBBB
            B....#..B
            B...##..B
            B##.###.B
            BBBBBBBBB
        `);
        const start = at(1, 2, { supplies: { "minecart-rail": 2 } });
        const step = build(cave, start, "minecart-rail", { x: 2, y: 2 });
        // Across, then down into the dip, where the wall stops it.
        assert.deepEqual(
            step.play?.placed.map(({ x, y }) => [x, y]),
            [[1, 2], [2, 2], [3, 3]],
        );
        assert.equal(step.play?.cardId, null);
        assert.equal(step.play?.used, "minecart-rail");
        assert.deepEqual(step.state.supplies, { "minecart-rail": 1 });
        assert.equal(step.state.light, start.light - light.build);
        assert.equal(step.state.plays, 1);
    });

    it("climbs a step and stops at the kit's length", () => {
        const floor = "B" + ".".repeat(railLength + 4) + "B";
        const cave = drawn(`
            B${"B".repeat(railLength + 4)}B
            ${floor}
            ${floor}
            B${"#".repeat(railLength + 4)}B
        `);
        const step = build(cave, at(1, 2, { supplies: { "minecart-rail": 1 } }), "minecart-rail", { x: 2, y: 2 });
        assert.equal(step.play?.placed.length, railLength);

        const ledge = drawn(`
            BBBBB
            B...B
            B...B
            B.#.B
            B####
        `);
        assert.deepEqual(
            build(ledge, at(1, 3, { supplies: { "minecart-rail": 1 } }), "minecart-rail", { x: 2, y: 3 }).play?.placed.map(({ x, y }) => [x, y]),
            [[1, 3], [2, 2], [3, 3]],
        );

        // Not under a roof too low to ride under.
        const low = drawn(`
            BBBBBB
            B..BBB
            B.....
            B#####
        `);
        assert.deepEqual(
            build(low, at(1, 2, { supplies: { "minecart-rail": 1 } }), "minecart-rail", { x: 2, y: 2 }).play?.placed.map(({ x, y }) => [x, y]),
            [[1, 2], [2, 2]],
        );
    });

    it("runs a lift up a shaft, taking a rope's place, and carries on along a line already there", () => {
        const cave = drawn(
            `
            B.B
            B.B
            B.B
            B.B
            BBB
        `,
            [[1, 1, "rope"], [1, 0, "lift"]],
        );
        const step = build(cave, at(1, 3, { supplies: { "lift-kit": 1 } }), "lift-kit", { x: 1, y: 1 });
        assert.deepEqual(step.play?.placed.map(({ x, y, fixture }) => [x, y, fixture]), [[1, 3, "lift"], [1, 2, "lift"], [1, 1, "lift"]]);
    });

    it("hangs a packed rope down through open space from a tile next to the player", () => {
        const cave = drawn(`
            BBBBB
            B..BB
            B#.BB
            B#.BB
            B#.BB
            B###B
        `);
        const start = at(1, 1, { supplies: { rope: 1 } });
        const step = build(cave, start, "rope", { x: 2, y: 1 });
        assert.deepEqual(
            step.play?.placed,
            [1, 2, 3, 4].map((y) => ({ x: 2, y, fixture: "rope" })),
        );
        assert.deepEqual(step.edits, [1, 2, 3, 4].map((y) => ({ x: 2, y, fixture: "rope" })));
        assert.deepEqual(step.state.supplies, { rope: 0 });
        assert.equal(step.state.light, start.light - light.build);
        refusesBuild(cave, step.state, "rope", { x: 2, y: 1 }, /haven't packed that/);
        refusesBuild(cave, start, "rope", { x: 1, y: 2 }, /open space/);
    });

    it("throws a rope up out of a pit, to catch on the lip of the hole above", () => {
        // Wide enough that the walls are out of reach of the lip.
        const pit = `
            B##.##B
            B##.##B
            B.....B
            B.....B
            B.....B
            B#####B
        `;
        const cave = drawn(pit);
        const start = at(3, 4, { supplies: { rope: 2 } });
        refuses(cave, start, 3, 1, /can't stand there/);
        const step = build(cave, start, "rope", { x: 3, y: 2 });
        assert.deepEqual(step.play?.placed, [4, 3, 2, 1].map((y) => ({ x: 3, y, fixture: "rope" })));
        assert.deepEqual(step.state.supplies, { rope: 1 });
        const roped = drawn(pit, [4, 3, 2, 1].map((y): [number, number, Fixture] => [3, y, "rope"]));
        assert.equal(step.state.light - stepMining(roped, step.state, { type: "move", x: 3, y: 1 }).state.light, 3 * light.move);
    });

    it("throws a rope up only as far as its length, and keeps it when nothing catches", () => {
        const cave = drawn(`
            BBBBBBB
            B.....B
            B.....B
            B.....B
            B.....B
            B.....B
            B.....B
            B.....B
            BB###BB
        `);
        refusesBuild(cave, at(3, 7, { supplies: { rope: 1 } }), "rope", { x: 3, y: 5 }, /within reach/);
        const low = drawn(`
            BBBBB
            B...B
            B...B
            B###B
        `);
        const step = build(low, at(2, 2, { supplies: { rope: 1 } }), "rope", { x: 2, y: 0 });
        assert.deepEqual(step.play?.placed, [2, 1].map((y) => ({ x: 2, y, fixture: "rope" })), "caught on the roof");
    });

    it("refuses a build without the kit, off a tile next to the player, or the wrong way", () => {
        const cave = drawn(`
            B...B
            B...B
            BBBBB
        `);
        const kitted = at(2, 1, { supplies: { "minecart-rail": 1, "lift-kit": 1, "lamp-oil": 1, rope: 1 } });
        refusesBuild(cave, at(2, 1), "minecart-rail", { x: 3, y: 1 }, /haven't packed that/);
        refusesBuild(cave, kitted, "lamp-oil", { x: 3, y: 1 }, /isn't something to build/);
        refusesBuild(cave, kitted, "minecart-rail", { x: 2, y: 2 }, /left or right/);
        refusesBuild(cave, kitted, "rope", { x: 2, y: 0 }, /next to you/);
        refusesBuild(cave, kitted, "lift-kit", { x: 3, y: 1 }, /straight up or down/);
        refusesBuild(cave, kitted, "minecart-rail", { x: 4, y: 1 }, /next to you/);
        refusesBuild(cave, { ...kitted, light: 0 }, "minecart-rail", { x: 3, y: 1 }, /too low/);
        refusesBuild(cave, at(2, 0, { supplies: { "minecart-rail": 1 } }), "minecart-rail", { x: 3, y: 0 }, /solid ground/);
    });

    it("lays planks across open air from the edge, as a bridge to walk over", () => {
        const cave = drawn(`
            B.........B
            B.........B
            B###...###B
            B###...###B
            B#########B
        `);
        const start = at(3, 1, { supplies: { platform: 1 } });
        const step = build(cave, start, "platform", { x: 4, y: 0 });
        assert.deepEqual(step.play?.placed, [4, 5, 6].map((x) => ({ x, y: 2, fixture: "platform" })), "beside the head or the feet: flat, stopping at the far side");
        assert.deepEqual(step.edits, [4, 5, 6].map((x) => ({ x, y: 2, tile: "platform" })));
        assert.deepEqual(step.state.supplies, { platform: 0 });
        assert.equal(step.state.light, start.light - light.build);

        const bridged = drawn(`
            B.........B
            B.........B
            B###===###B
            B###...###B
            B#########B
        `);
        const across = stepMining(bridged, at(3, 1), { type: "move", x: 8, y: 1 });
        assert.deepEqual(across.falls, []);
        assert.equal(across.state.light, at(3, 1).light - 5 * light.move);
        refusesBuild(cave, at(2, 1, { supplies: { platform: 1 } }), "platform", { x: 3, y: 1 }, /open air/);
        refusesBuild(cave, at(3, 1, { supplies: { platform: 1 } }), "platform", { x: 3, y: 2 }, /left or right/);
    });

    it("drops through planks on purpose, and climbs up through them only on a rope or ladder", () => {
        const wide = drawn(`
            B.........B
            B.........B
            B###===###B
            B###...###B
            B###...###B
            B#########B
        `);
        const drop = stepMining(wide, at(5, 1), { type: "move", x: 5, y: 4 });
        assert.deepEqual(drop.falls, [{ from: { x: 5, y: 2 }, to: { x: 5, y: 4 }, damage: 0 }]);

        const shaft = `
            B.....B
            B.....B
            B##=##B
            B##.##B
            B##.##B
            B#####B
        `;
        refuses(drawn(shaft), at(3, 4), 3, 1, /can't get there/);
        const roped = drawn(shaft, [2, 3, 4].map((y): [number, number, Fixture] => [3, y, "rope"]));
        const up = stepMining(roped, at(3, 4), { type: "move", x: 3, y: 1 });
        assert.deepEqual([up.state.x, up.state.y], [3, 1]);
    });

    it("lays planks as stairs out of a cavern with nothing to grip, climbed a step at a time", () => {
        const cave = drawn(`
            B.......B
            B.......B
            B.......B
            B.......B
            B.......B
            B#######B
        `);
        const step = build(cave, at(4, 4, { supplies: { platform: 1 } }), "platform", { x: 5, y: 2 });
        assert.deepEqual(
            step.play?.placed.map(({ x, y }) => [x, y]),
            [[5, 4], [6, 3], [7, 2]],
            "up a tile per tile across, to the wall",
        );
        const stairs = drawn(`
            B.......B
            B.......B
            B......=B
            B.....=.B
            B....=..B
            B#######B
        `);
        const climb = stepMining(stairs, at(4, 4), { type: "move", x: 7, y: 1 });
        assert.equal(climb.state.light, at(4, 4).light - 3 * light.move);
        assert.deepEqual(climb.path, [{ x: 5, y: 3 }, { x: 6, y: 2 }, { x: 7, y: 1 }]);

        const down = build(cave, at(1, 1, { supplies: { platform: 1 } }), "platform", { x: 2, y: 2 });
        assert.deepEqual(down.play?.placed.map(({ x, y }) => [x, y]).slice(0, 2), [[2, 3], [3, 4]], "aimed below the feet: stairs down");
    });

    it("rides from one end of a line to the other in an instant, for nothing, but never from the middle", () => {
        const width = 30;
        const cave = drawn(
            `
            B${".".repeat(width)}B
            B${"#".repeat(width)}B
        `,
            Array.from({ length: width }, (_, i): [number, number, Fixture] => [i + 1, 0, "rail"]),
        );
        const ride = stepMining(cave, at(1, 0), { type: "move", x: width, y: 0 });
        assert.equal(ride.state.light, at(1, 0).light);
        assert.deepEqual(ride.path, [{ x: width, y: 0 }]);
        assert.deepEqual(ride.rides, [{ kind: "rail", from: { x: 1, y: 0 }, to: { x: width, y: 0 } }]);

        const back = stepMining(cave, ride.state, { type: "move", x: 1, y: 0 });
        assert.deepEqual(back.rides, [{ kind: "rail", from: { x: width, y: 0 }, to: { x: 1, y: 0 } }]);

        // From the middle: walk to the nearer end, ride, and walk on.
        const middle = stepMining(cave, at(5, 0), { type: "move", x: width - 1, y: 0 });
        assert.deepEqual(middle.rides, [{ kind: "rail", from: { x: 1, y: 0 }, to: { x: width, y: 0 } }]);
        assert.equal(middle.state.light, at(5, 0).light - 5 * light.move);

        const hop = stepMining(cave, at(1, 0), { type: "move", x: 2, y: 0 });
        assert.deepEqual(hop.rides, []);
        assert.equal(hop.state.light, at(1, 0).light - light.move);
    });

    it("rides a lift up with the lamp out, at no light or HP", () => {
        const cave = drawn(
            `
            B.B
            B.B
            B.B
            B.B
            B.B
            BBB
        `,
            [0, 1, 2, 3, 4].map((y): [number, number, Fixture] => [1, y, "lift"]),
        );
        const dark = at(1, 4, { light: 0, deepest: 4 });
        const step = stepMining(cave, dark, { type: "move", x: 1, y: 0 });
        assert.deepEqual(step.state, { ...dark, y: 0 });
        assert.deepEqual(step.rides, [{ kind: "lift", from: { x: 1, y: 4 }, to: { x: 1, y: 0 } }]);
    });
});

describe("cave Run torches", () => {
    const build = (cave: CaveReader, state: CaveRunState, target: { x: number; y: number }) => stepMining(cave, state, { type: "build", supplyId: "torch", target });
    const refusesTorch = (cave: CaveReader, state: CaveRunState, target: { x: number; y: number }, message: RegExp) =>
        assert.throws(() => build(cave, state, target), (error: unknown) => error instanceof MiningRuleError && message.test(error.message));
    const hall = drawn(`
        B.....B
        B.....B
        B.....B
        B.....B
        BBBBBBB
    `);

    it("sets a torch where the player stands, as a turn, and lights round it for good", () => {
        const start = at(3, 3, { supplies: { torch: 2 } });
        const step = build(hall, start, { x: 3, y: 3 });
        assert.deepEqual(step.play?.placed, [{ x: 3, y: 3, fixture: "torch" }]);
        assert.deepEqual(step.edits, [{ x: 3, y: 3, fixture: "torch" }]);
        assert.equal(step.state.light, start.light - light.build);
        assert.equal(step.state.plays, 1);
        assert.deepEqual(step.state.supplies, { torch: 1 });
        const seen = new Set(step.seen.map(({ x, y }) => `${x},${y}`));
        for (const { x, y } of torchLight(hall, { x: 3, y: 3 }).lit) assert.ok(seen.has(`${x},${y}`), `${x},${y} lit by the torch`);
    });

    it("needs open, dry space next to the player, empty, with rock to fix it to", () => {
        const start = at(3, 3, { supplies: { torch: 1 } });
        refusesTorch(hall, start, { x: 5, y: 3 }, /where you stand, or next to you/);
        refusesTorch(hall, start, { x: 3, y: 4 }, /open, dry space/);
        refusesTorch(hall, start, { x: 4, y: 1 }, /rock beside it/);
        const roped = drawn("B.....B\nB.....B\nB.....B\nB.....B\nBBBBBBB", [[2, 3, "rope"]]);
        refusesTorch(roped, start, { x: 2, y: 3 }, /something there already/);
        const wet = drawn(`
            B.....B
            B.....B
            B..~..B
            BBBBBBB
        `);
        refusesTorch(wet, at(2, 2, { supplies: { torch: 1 } }), { x: 3, y: 2 }, /open, dry space/);
        refusesTorch(hall, at(3, 3), { x: 3, y: 3 }, /haven't packed that/);
    });

    it("holds nobody up, where a rope would", () => {
        const map = "B.....B\nB.....B\nB.....B\nB.....B\nBBBBBBB";
        refuses(drawn(map, [[4, 1, "torch"]]), at(3, 3), 4, 1, /can't stand there/);
        const rope = drawn(map, [1, 2, 3].map((y): [number, number, Fixture] => [4, y, "rope"]));
        assert.equal(stepMining(rope, at(3, 3), { type: "move", x: 4, y: 1 }).state.y, 1);
    });

    it("lets the player walk its light with the lamp out at no HP, and the dark past it at HP a tile", () => {
        const cave = drawn(
            `
            B..........B
            BBBBBBBBBBBB
        `,
            [[2, 0, "torch"]],
        );
        const { radius } = MINING.run.torch;
        const inLight = stepMining(cave, at(1, 0, { light: 0 }), { type: "move", x: 2 + radius, y: 0 });
        assert.equal(inLight.state.hp, 50);
        const past = stepMining(cave, at(1, 0, { light: 0 }), { type: "move", x: 2 + radius + 3, y: 0 });
        assert.equal(past.state.hp, 50 - 3 * MINING.run.dark.hpPerTile);
    });
});
