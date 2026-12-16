import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT, FORAGING } from "../content";
import type { AxeStats, TreeGrowth, TreeTarget } from "../content/foraging";
import {
    cardTargets,
    exposedLayer,
    isGlowing,
    ForagingRuleError,
    haulXp,
    newForagingState,
    previewGrowths,
    resumeForagingState,
    rollTree,
    stepForaging,
    treeProgress,
    visibleTraits,
    type ForagingState,
    type RolledTree,
} from "./foraging-run";

function axe(itemId: string): AxeStats {
    const item = CONTENT.items[itemId];
    assert.ok(item?.kind === "equipment" && item.axe, `${itemId} is an axe`);
    return item.axe;
}

type Start = { traits?: RolledTree["traits"]; growths?: RolledTree["growths"]; axe?: string; fortune?: number; seed?: number };

/** A Run on a hand-made tree, with each card in the hand once (ids `inv-<card>`). */
function start(speciesId: string, cards: string[], opts: Start = {}): ForagingState {
    const hand = cards.map((cardId) => ({ inventoryId: `inv-${cardId}`, itemId: `card.forage.${cardId}`, cardId: `forage.${cardId}`, chargesLeft: 40 }));
    const tree: RolledTree = { speciesId, traits: opts.traits ?? [], growths: opts.growths ?? [] };
    return newForagingState(tree, hand, { axe: axe(opts.axe ?? "felling-axe"), fortune: opts.fortune ?? 0 }, opts.seed ?? 1);
}

const play = (state: ForagingState, card: string, target?: TreeTarget) =>
    stepForaging(state, { type: "play", inventoryId: `inv-${card}`, target });

const playN = (state: ForagingState, card: string, times: number) => {
    for (let i = 0; i < times; i++) state = play(state, card);
    return state;
};

describe("rolling a tree", () => {
    it("is the same tree for the same seed", () => {
        assert.deepEqual(rollTree(42), rollTree(42));
    });

    it("rolls every species, one or two different traits, and fungus on every Fungus-covered tree", () => {
        const seen = new Set<string>();
        for (let seed = 0; seed < 400; seed++) {
            const tree = rollTree(seed);
            seen.add(tree.speciesId);
            assert.ok(tree.traits.length >= 1 && tree.traits.length <= 2, `seed ${seed}`);
            assert.equal(new Set(tree.traits).size, tree.traits.length);
            if (tree.traits.includes("fungus-covered")) assert.ok(tree.growths.includes("bracket-fungus"), `seed ${seed}`);
        }
        assert.deepEqual([...seen].sort(), Object.keys(CONTENT.trees).sort());
    });

    it("hides Knotty until Knock on Wood", () => {
        let state = start("oak", ["knock-on-wood", "hack"], { traits: ["knotty", "burl"] });
        assert.deepEqual(visibleTraits(state.tree), ["burl"]);
        state = play(state, "knock-on-wood");
        assert.ok(state.inspected);
        assert.deepEqual(visibleTraits(state.tree, state.inspected), ["knotty", "burl"]);
        assert.ok(state.lastTurn.includes(`${state.resin} resin left in it`));
        assert.throws(() => play(state, "knock-on-wood"), /Once per Run/);
    });
});

describe("starting a Run", () => {
    it("refuses a card the axe can't play: the axe is fixed for the Run", () => {
        assert.throws(() => start("oak", ["peel-bark"]), ForagingRuleError);
        assert.doesNotThrow(() => start("oak", ["peel-bark"], { axe: "hatchet" }));
    });

    it("gives Rotten trees less Integrity and Ancient ones more", () => {
        assert.equal(start("oak", ["hack"]).integrity, 115);
        assert.equal(start("oak", ["hack"], { traits: ["rotten"] }).integrity, 92);
        assert.equal(start("oak", ["hack"], { traits: ["ancient"] }).integrity, 173);
    });
});

describe("chop cards", () => {
    it("Hack deals its damage plus the axe's chop bonus", () => {
        const state = play(start("oak", ["hack"]), "hack");
        assert.equal(state.integrity, 115 - (12 + 3));
        assert.equal(state.fatigue, FORAGING.fatigue - 1);
        assert.equal(state.hand[0]!.chargesLeft, 39);
    });

    it("bites deeper once the bark is stripped", () => {
        // Apple has 2 bark: already under the 3 that softens chops.
        assert.equal(play(start("apple", ["hack"]), "hack").integrity, 75 - (12 + 3 + 3));
    });

    it("hits harder on a Rotten tree", () => {
        assert.equal(play(start("oak", ["hack"], { traits: ["rotten"] }), "hack").integrity, 92 - Math.round(15 * 1.25));
    });

    it("Heavy Swing glances off a Knotty tree ", () => {
        const state = play(start("oak", ["heavy-swing"], { traits: ["knotty"] }), "heavy-swing");
        assert.equal(state.integrity, 115 - Math.round(29 * 0.6));
    });

    it("Careful Cut gets no axe bonus", () => {
        const state = play(start("oak", ["careful-cut"], { axe: "hatchet" }), "careful-cut");
        assert.equal(state.integrity, 115 - 4);
    });
});

describe("notch cards", () => {
    it("Undercut adds Notch up to 4, and later chops gain 3 per Notch on every hit", () => {
        let state = start("oak", ["undercut", "twin-strokes"]);
        state = play(state, "undercut");
        assert.equal(state.integrity, 115 - (6 + 3));
        assert.equal(state.notch, 1);
        const before = state.integrity;
        state = play(state, "twin-strokes");
        assert.equal(before - state.integrity, 2 * (7 + 3 + 3));
        assert.equal(state.notch, 1);
        state = playN(state, "undercut", 5);
        assert.equal(state.notch, 4);
    });

    it("Clean Fell spends all Notch, and felling with it adds Foraging Fortune per Notch", () => {
        let state = playN(start("apple", ["undercut", "clean-fell"]), "undercut", 4);
        assert.equal(state.notch, 4);
        // Whatever the cuts turned up, all its logs.
        Object.assign(state, { growths: {}, logs: 3, rotted: 0 });
        state = play(state, "clean-fell");
        assert.equal(state.result?.kind, "felled");
        assert.equal(state.fellFortune, 4 * 25);
        // 100 Fortune: each 100 adds the haul again.
        assert.deepEqual(state.result?.haul.find((entry) => entry.itemId === "apple-log"), { itemId: "apple-log", quantity: 6 });
    });

    it("Clean Fell that doesn't fell spends the Notch for nothing extra", () => {
        let state = play(start("oak", ["undercut", "clean-fell"]), "undercut");
        state = play(state, "clean-fell");
        assert.equal(state.result, null);
        assert.equal(state.notch, 0);
        assert.equal(state.fellFortune, 0);
    });
});

describe("Careful Cut takes the exposed layer", () => {
    const cut = (opts: Start, integrity: number) => {
        const state = start("oak", ["careful-cut"], { axe: "hatchet", ...opts });
        state.integrity = integrity;
        return play(state, "careful-cut");
    };

    it("bark, then sapwood, then heartwood", () => {
        assert.equal(cut({}, 115).haul.bark, 1);
        const sap = cut({}, 74);
        assert.equal(exposedLayer(sap), "sapwood");
        assert.equal(sap.haul["oak-sapwood"], 1);
        assert.equal(cut({}, 30).haul["oak-heartwood"], 1);
    });

    it("punk wood from a Rotten heartwood, double on a Knotty tree", () => {
        assert.equal(cut({ traits: ["rotten"] }, 20).haul["punk-wood"], 1);
        assert.equal(cut({ traits: ["knotty"] }, 74).haul["oak-sapwood"], 2);
    });

    it("frees the Burl once, past the bark", () => {
        assert.equal(cut({ traits: ["burl"] }, 115).haul["burl-wood"], undefined);
        let state = cut({ traits: ["burl"] }, 74);
        assert.equal(state.haul["burl-wood"], 1);
        state = play(state, "careful-cut");
        assert.equal(state.haul["burl-wood"], 1);
    });
});

describe("strip cards", () => {
    it("Peel Bark takes 2, plus the Hatchet's strip bonus, and needs bark", () => {
        let state = play(start("birch", ["peel-bark", "hack"], { axe: "hatchet" }), "peel-bark");
        assert.equal(state.haul.bark, 3);
        assert.equal(state.bark, 6 - 3);
        state = play(state, "peel-bark");
        assert.equal(state.bark, 0);
        assert.equal(state.haul.bark, 6);
        assert.throws(() => play(state, "peel-bark"), /No bark left/);
    });

    it("Gentle Pick takes 2 from the canopy, but not through Ivy", () => {
        let state = start("apple", ["gentle-pick", "gentle-hands"], { growths: ["ivy"] });
        assert.throws(() => play(state, "gentle-pick"), /Ivy covers the canopy/);
        state = play(state, "gentle-hands");
        assert.equal(state.haul["ivy-fiber"], 3);
        state = play(state, "gentle-pick");
        assert.equal(state.haul.apple, 2);
        assert.equal(state.canopy, 8 - 2);
    });

    it("Gentle Hands needs a target when there's a choice", () => {
        const state = start("oak", ["gentle-hands"], { growths: ["beehive", "ivy"] });
        assert.throws(() => play(state, "gentle-hands"), /Pick what to harvest/);
        const next = play(state, "gentle-hands", "beehive");
        assert.equal(next.haul.honey, 3);
        assert.equal(next.growths.beehive, undefined);
        assert.throws(() => play(next, "gentle-hands", "beehive"), /isn't there/);
    });
});

describe("tap", () => {
    it("drips at each turn's end, with the Forester's Axe bonus, until the pool is dry", () => {
        let state = play(start("pine", ["tap", "careful-cut"], { axe: "foresters-axe" }), "tap");
        assert.equal(state.tapYield, 1 + 1);
        assert.equal(state.haul.resin, 2);
        assert.throws(() => play(state, "tap"), /Already tapped/);
        state = playN(state, "careful-cut", 4);
        assert.equal(state.haul.resin, 7);
        assert.equal(state.resin, 0);
    });

    it("gives more on a Sap-rich tree, and double in a Sap Surge", () => {
        let state = start("pine", ["tap", "careful-cut"], { axe: "foresters-axe", traits: ["sap-rich"] });
        assert.equal(state.resin, Math.round(7 * 1.5));
        state = play(state, "tap");
        assert.equal(state.haul.resin, 2 + 1);
        state.warnings = ["sap-surge"];
        state = play(state, "careful-cut");
        assert.equal(state.haul.resin, 3 + 6);
    });
});

describe("recover", () => {
    it("Catch Breath gives 4 Fatigue back, up to the start, once per Run", () => {
        let state = playN(start("oak", ["heavy-swing", "catch-breath"]), "heavy-swing", 2);
        assert.equal(state.fatigue, 12 - 6);
        state = play(state, "catch-breath");
        assert.equal(state.fatigue, 12 - 2);
        assert.throws(() => play(state, "catch-breath"), /Once per Run/);
        const fresh = play(start("oak", ["catch-breath"]), "catch-breath");
        assert.equal(fresh.fatigue, 12);
    });
});

describe("what's on the tree", () => {
    const rest = (state: ForagingState) => play(state, "catch-breath");
    const living = (growths: TreeGrowth[], cards: string[] = [], opts: Start = {}) => start("oak", ["catch-breath", ...cards], { ...opts, growths });
    const next = (state: ForagingState, id: TreeGrowth) => previewGrowths(state.tree, treeProgress(state)).find((move) => move.id === id)!;

    it("bees make honey and fruit, then swarm with all of it", () => {
        let state = living(["beehive"], ["gentle-pick", "undercut"]);
        assert.equal(next(state, "beehive").clock, 4);
        state = rest(state);
        assert.deepEqual([state.growths.beehive, state.canopy], [4, 7]);
        state = play(play(state, "gentle-pick"), "gentle-pick");
        assert.equal(state.growths.beehive, 6);
        assert.deepEqual(next(state, "beehive"), { id: "beehive", text: "Swarms, and takes the honey", idle: false, clock: 1 });
        state = play(state, "gentle-pick");
        assert.equal(state.growths.beehive, undefined);
        assert.equal(state.haul.honey, undefined);
    });

    it("smoked bees neither work nor swarm", () => {
        const state = living(["beehive"], ["smoke-the-hive"]);
        state.growths.beehive = 6;
        assert.equal(play(state, "smoke-the-hive").growths.beehive, 6);
    });

    it("Bracket Fungus eats bark and grows until there's none, twice as fast on a Fungus-covered tree", () => {
        let state = rest(living(["bracket-fungus"], ["gentle-pick"]));
        assert.deepEqual([state.growths["bracket-fungus"], state.bark], [3, 3]);
        state.bark = 0;
        state = play(state, "gentle-pick");
        assert.equal(state.growths["bracket-fungus"], 3);
        assert.equal(rest(living(["bracket-fungus"], [], { traits: ["fungus-covered"] })).growths["bracket-fungus"], 4);
    });

    it("Heart Rot turns a log to punk wood each turn and softens the tree; harvesting cuts it out", () => {
        const state = rest(living(["heart-rot"], ["hack", "gentle-hands"]));
        assert.deepEqual([state.logs, state.rotted], [6, 1]);
        assert.equal(state.integrity - play(state, "hack").integrity, 12 + 3 + 2);
        const cutOut = play(state, "gentle-hands");
        assert.equal(cutOut.growths["heart-rot"], undefined);
        assert.deepEqual([cutOut.logs, cutOut.haul["punk-wood"]], [6, 1]);
        state.integrity = 1;
        const felled = play(state, "hack");
        assert.deepEqual([felled.haul["oak-log"], felled.haul["punk-wood"]], [6, 1]);
        const last = living(["heart-rot"]);
        last.logs = 1;
        assert.equal(rest(last).logs, 1, "never the last log");
    });

    it("a Glowcap opens every third turn, and is worth more open", () => {
        let state = living(["glowcap"], ["gentle-pick", "gentle-hands"]);
        assert.equal(play(state, "gentle-hands").haul.glowcap, 1);
        assert.equal(next(state, "glowcap").clock, 3);
        state = play(play(rest(state), "gentle-pick"), "gentle-pick");
        assert.ok(isGlowing(state));
        assert.equal(play(state, "gentle-hands").haul.glowcap, FORAGING.glowcap.open);
        assert.ok(!isGlowing(play(state, "gentle-pick")));
    });

    it("grubs fatten until a woodpecker comes; it eats them, drills a hollow open and flies off when they're gone", () => {
        let state = living(["grub-colony"], ["gentle-pick", "gentle-hands", "undercut"]);
        assert.equal(next(state, "grub-colony").clock, 2);
        state = rest(state);
        assert.deepEqual(state.growths, { "grub-colony": 4 });
        state = play(state, "gentle-pick");
        assert.deepEqual(state.growths, { "grub-colony": 5, woodpecker: 0 });
        state = play(play(state, "gentle-pick"), "gentle-pick");
        assert.deepEqual(state.growths, { "grub-colony": 3, woodpecker: 2 });
        state = play(state, "gentle-hands", "grub-colony");
        assert.equal(state.haul.grubs, 3);
        assert.deepEqual([state.growths, state.hollow], [{}, null]);

        const drilling = living(["grub-colony", "woodpecker"], ["gentle-hands"]);
        drilling.growths.woodpecker = 2;
        state = rest(drilling);
        assert.equal(state.hollow, "open");
        const taken = play(state, "gentle-hands", "hollow");
        assert.equal(taken.hollow, "taken");
        assert.ok(Object.keys(taken.haul).length > 0, "a hollow always holds something");
    });

    it("a loud chop scares the woodpecker off the grubs", () => {
        const state = play(living(["grub-colony", "woodpecker"], ["heavy-swing"]), "heavy-swing");
        assert.equal(state.growths.woodpecker, undefined);
        assert.equal(state.growths["grub-colony"], 4);
        assert.equal(play(living(["grub-colony", "woodpecker"], ["hack"]), "hack").growths.woodpecker, 1);
    });

    it("a squirrel hoards fruit, then runs off with it; raiding it first gives it all with a roll for every 3", () => {
        let state = living(["squirrel"], ["gentle-hands", "gentle-pick", "tap"], { axe: "foresters-axe" });
        state = play(rest(state), "gentle-pick");
        assert.equal(state.growths.squirrel, 4);
        const raid = play(state, "gentle-hands");
        assert.ok(raid.haul.acorn! >= 2 + 4);
        state = play(state, "tap");
        assert.deepEqual([state.growths.squirrel, next(state, "squirrel").clock], [5, 1]);
        state.canopy = 6;
        assert.equal(play(state, "gentle-pick").growths.squirrel, undefined);
    });

    it("ivy covers the canopy at first; trained elsewhere, nothing touches what it covers", () => {
        let state = living(["bracket-fungus", "grub-colony", "woodpecker", "ivy"], ["train-the-ivy", "gentle-hands", "gentle-pick"]);
        const aim = (card: string) => cardTargets(state, state.hand.find((entry) => entry.inventoryId === `inv-${card}`)!);
        assert.deepEqual(aim("train-the-ivy"), ["bark", "bracket-fungus", "grub-colony"]);
        assert.throws(() => play(state, "train-the-ivy", "canopy"), /Pick what to train/);
        state = play(state, "train-the-ivy", "grub-colony");
        assert.deepEqual([state.growths["grub-colony"], state.growths.woodpecker], [4, undefined], "nothing left for it to eat");
        assert.ok(!aim("gentle-hands").includes("grub-colony"));
        assert.equal(play(state, "gentle-pick").haul.acorn, 2);
        const bark = state.bark;
        state = play(state, "train-the-ivy", "bark");
        assert.equal(state.bark, bark);
        state = play(state, "gentle-hands", "ivy");
        assert.equal(state.ivyOn, null);
    });

    it("Sit and Watch gives everything an extra turn", () => {
        const state = play(living(["beehive"], ["sit-and-watch"]), "sit-and-watch");
        assert.deepEqual([state.growths.beehive, state.canopy], [5, 8]);
    });

    it("Light Touch takes half and leaves the rest to grow", () => {
        const state = living(["bracket-fungus"], ["light-touch"]);
        state.growths["bracket-fungus"] = 6;
        const after = play(state, "light-touch");
        assert.equal(after.haul["bracket-fungus"], 3);
        assert.equal(after.growths["bracket-fungus"], 4);
    });

    it("Honey Slather takes honey from the hive, or else the haul, and honeyed fungus rolls for something rarer", () => {
        const bare = living(["bracket-fungus"], ["honey-slather"]);
        assert.throws(() => play(bare, "honey-slather"), /Needs 2 honey/);
        // No hive: this Run's honey instead.
        assert.equal(play({ ...bare, haul: { honey: 3 } }, "honey-slather").haul.honey, 1);
        const state = living(["bracket-fungus", "beehive"], ["honey-slather", "gentle-hands"]);
        // Too little in the hive: the haul pays.
        assert.equal(play({ ...state, growths: { ...state.growths, beehive: 1 }, haul: { honey: 2 } }, "honey-slather").haul.honey, undefined);
        let rare = 0;
        for (let seed = 0; seed < 40; seed++) {
            let honied = play({ ...state, seed }, "honey-slather");
            // 3 in the hive, 2 taken, and it makes 1 on its turn: it stays and fills again.
            assert.equal(honied.growths.beehive, 2);
            assert.equal(honied.haul.honey, undefined);
            assert.throws(() => play(honied, "honey-slather"), /Already slathered/);
            honied.growths["bracket-fungus"] = 6;
            honied = play(honied, "gentle-hands", "bracket-fungus");
            assert.ok(honied.haul["bracket-fungus"]! >= 6);
            if (honied.haul["amber-cap"] || honied.haul.kingcap) rare++;
        }
        assert.ok(rare > 10 && rare < 40, `${rare} of 40`);
    });

    it("the preview says what each does next, and changes nothing", () => {
        const state = living(["beehive", "heart-rot", "squirrel"]);
        const before = structuredClone(state);
        const moves = previewGrowths(state.tree, treeProgress(state));
        assert.deepEqual(moves.map((move) => move.text), ["+1 Honey, +1 Acorn. Swarms in 4", "Rots 1 log", "Stashes 1 Acorn. Leaves in 4"]);
        assert.deepEqual(state, before);
        const after = rest(state);
        for (const move of moves) assert.ok(after.lastTurn.some((line) => line.endsWith(move.text)), move.text);
    });
});

describe("chopping finds things", () => {
    const finds = (card: string, opts: Start & { integrity?: number } = {}) => {
        const seen: Record<string, number> = {};
        for (let seed = 0; seed < 120; seed++) {
            const state = start("oak", [card], { ...opts, axe: opts.axe ?? (card === "careful-cut" ? "hatchet" : "felling-axe"), seed });
            if (opts.integrity) state.integrity = opts.integrity;
            for (const id of Object.keys(play(state, card).growths)) seen[id] = (seen[id] ?? 0) + 1;
        }
        return seen;
    };

    it("one a chop, which acts from the next turn; nothing from other cards", () => {
        const state = play(start("oak", ["hack", "gentle-pick"]), "hack");
        const [id] = Object.keys(state.growths) as TreeGrowth[];
        assert.equal(Object.keys(state.growths).length, 1);
        assert.equal(state.growths[id!], FORAGING.growths[id!].quantity);
        assert.ok(state.lastTurn.includes(`Found: ${FORAGING.growths[id!].name}`));
        assert.deepEqual(play(start("oak", ["gentle-pick"]), "gentle-pick").growths, {});
    });

    it("loud chops find mostly animals, quiet ones none", () => {
        const loud = finds("heavy-swing");
        const plain = finds("hack");
        assert.ok(loud.beehive! + loud.squirrel! > plain.beehive! + plain.squirrel!);
        const quiet = finds("careful-cut");
        assert.equal((quiet.beehive ?? 0) + (quiet.squirrel ?? 0) + (quiet.woodpecker ?? 0), 0);
    });

    it("finds more of it deeper, and Glowcaps only past the bark", () => {
        assert.equal(finds("hack").glowcap, undefined);
        assert.ok(finds("hack", { integrity: 80 }).glowcap! > 0);
        for (let seed = 0; seed < 60; seed++) {
            const state = start("oak", ["hack"], { seed });
            state.integrity = 40;
            const { beehive } = play(state, "hack").growths;
            if (beehive !== undefined) assert.equal(beehive, 5);
        }
    });

    it("nothing more once there are four things on the tree", () => {
        const growths: TreeGrowth[] = ["beehive", "bracket-fungus", "squirrel", "ivy"];
        assert.deepEqual(Object.keys(play(start("oak", ["hack"], { growths }), "hack").growths).sort(), [...growths].sort());
    });

    it("a sick tree shows its fungus from the start; others show nothing", () => {
        for (let seed = 0; seed < 200; seed++) {
            const { traits, growths } = rollTree(seed);
            assert.deepEqual(growths, [...(traits.includes("fungus-covered") ? ["bracket-fungus"] : []), ...(traits.includes("rotten") ? ["heart-rot"] : [])]);
        }
    });
});

describe("the Beehive", () => {
    it("is hard work unsmoked: harvesting it costs 4 more Fatigue", () => {
        const state = play(start("oak", ["gentle-hands", "hack"], { growths: ["beehive"] }), "gentle-hands");
        assert.equal(state.haul.honey, 3);
        assert.equal(state.fatigue, 12 - 1 - 4);
    });

    it("costs nothing extra for 2 turns after Smoke the Hive", () => {
        let state = start("oak", ["smoke-the-hive", "gentle-hands", "hack"], { growths: ["beehive", "ivy"] });
        state = play(state, "smoke-the-hive");
        state = play(state, "hack");
        state = play(state, "gentle-hands", "beehive");
        assert.equal(state.fatigue, 12 - 3);
        assert.equal(state.smoked, 0);
        assert.throws(() => play(state, "smoke-the-hive"), /No hive to smoke/);
    });

    it("wakes up after 2 turns", () => {
        let state = play(start("oak", ["smoke-the-hive", "gentle-hands", "gentle-pick"], { growths: ["beehive"] }), "smoke-the-hive");
        state = playN(state, "gentle-pick", 2);
        assert.equal(state.smoked, 0);
        state = play(state, "gentle-hands");
        assert.equal(state.fatigue, 12 - 1 - 2 - 1 - 4);
    });

    it("can't be harvested without the Fatigue for it", () => {
        const state = { ...start("oak", ["gentle-hands"], { growths: ["beehive"] }), fatigue: 3 };
        assert.throws(() => play(state, "gentle-hands"), /Too tired/);
    });
});

describe("events", () => {
    it("a Sap Surge is warned a turn ahead and doubles Tap for 2 turns", () => {
        let state = play(start("pine", ["tap", "careful-cut"], { axe: "foresters-axe" }), "tap");
        state.warnings = ["sap-surge"];
        state = play(state, "careful-cut");
        assert.equal(state.surgeTurns, 1);
        assert.equal(state.haul.resin, 2 + 4);
    });

    it("rolls Sap Surge warnings on its own", () => {
        let warned = 0;
        for (let seed = 0; seed < 50; seed++) {
            const state = play(start("pine", ["careful-cut"], { axe: "hatchet", seed }), "careful-cut");
            if (state.warnings.includes("sap-surge")) warned++;
        }
        assert.ok(warned > 5 && warned < 30, `${warned} of 50`);
    });

    it("a Hollow is warned once the cut reaches the Sapwood, opens the turn after, and can be taken once", () => {
        let state = start("oak", ["hack", "gentle-hands"], { traits: ["hollow"] });
        assert.throws(() => play(state, "gentle-hands", "hollow"), /Nothing to harvest/);
        state = playN(state, "hack", 3);
        assert.equal(exposedLayer(state), "sapwood");
        assert.deepEqual(state.warnings, ["exposed-hollow"]);
        assert.equal(state.hollow, "closed");
        state = play(state, "hack");
        assert.equal(state.hollow, "open");
        state = play(state, "gentle-hands", "hollow");
        assert.equal(state.hollow, "taken");
    });

    it("an open hollow sometimes holds an Owl Feather", () => {
        let feathers = 0;
        for (let seed = 0; seed < 500; seed++) {
            const state = start("oak", ["gentle-hands"], { traits: ["hollow"], seed });
            state.hollow = "open";
            if (play(state, "gentle-hands", "hollow").haul["owl-feather"]) feathers++;
        }
        assert.ok(feathers > 5 && feathers < 50, `${feathers} of 500`);
    });
});

describe("the fall", () => {
    it("gives logs and branches with Foraging Fortune and the species' XP, and reports what was left", () => {
        const state = play({ ...start("apple", ["hack"], { fortune: 100, growths: ["beehive"] }), integrity: 1 }, "hack");
        assert.equal(state.result?.kind, "felled");
        assert.equal(state.integrity, 0);
        assert.equal(state.result?.xp, CONTENT.trees.apple!.xp);
        const haul = Object.fromEntries(state.result!.haul.map((entry) => [entry.itemId, entry.quantity]));
        assert.deepEqual(haul, { "apple-log": 6, branches: 6 });
        const lost = Object.fromEntries(state.result!.lost.map((entry) => [entry.itemId, entry.quantity]));
        assert.deepEqual(lost, { bark: 2, apple: 8, resin: 1, honey: 3 });
        assert.throws(() => play(state, "hack"), /over/);
    });

    it("adds the species' XP to the XP for what was taken standing", () => {
        let state = play(start("apple", ["hack", "gentle-pick"]), "gentle-pick");
        state = play({ ...state, integrity: 1 }, "hack");
        assert.equal(state.result?.kind, "felled");
        assert.equal(state.result?.xp, 2 * FORAGING.xp.apple! + CONTENT.trees.apple!.xp);
    });

    it("has no turn limit: a late play still pays", () => {
        const state = play({ ...start("apple", ["gentle-pick"]), turn: 40 }, "gentle-pick");
        assert.equal(state.haul.apple, 2);
    });
});

describe("walking away", () => {
    it("keeps the haul and its XP, but gives no logs and no felling XP", () => {
        let state = play(start("apple", ["gentle-pick"]), "gentle-pick");
        state = stepForaging(state, { type: "walkAway" });
        assert.equal(state.result?.kind, "walked");
        assert.deepEqual(state.result?.haul, [{ itemId: "apple", quantity: 2 }]);
        assert.equal(state.result?.xp, 2 * FORAGING.xp.apple!);
    });

    it("leaves the tree as the work left it: the next Run resumes it, refilling nothing", () => {
        let state = play(start("apple", ["gentle-pick", "hack"]), "gentle-pick");
        state = stepForaging(playN(state, "hack", 3), { type: "walkAway" });
        const hand = [{ inventoryId: "inv-heavy-swing", itemId: "card.forage.heavy-swing", cardId: "forage.heavy-swing", chargesLeft: 40 }];
        const back = resumeForagingState(state.tree, treeProgress(state), hand, { axe: axe("felling-axe"), fortune: 0 }, 2);
        for (const key of ["integrity", "fatigue", "turn", "canopy", "bark"] as const) assert.equal(back[key], state[key], key);
        assert.deepEqual(back.haul, {});
        assert.equal(back.result, null);
        assert.equal(back.hand[0]?.cardId, "forage.heavy-swing");
        assert.throws(() => resumeForagingState(state.tree, treeProgress(state), hand, { axe: axe("hatchet"), fortune: 0 }, 2), ForagingRuleError);
    });

    it("happens on its own once nothing in the hand can be played; out of Fatigue, the tree is spent", () => {
        const state = play({ ...start("oak", ["careful-cut"], { axe: "hatchet" }), fatigue: 1 }, "careful-cut");
        assert.equal(state.fatigue, 0);
        assert.equal(state.result?.kind, "spent");
        assert.ok(state.result.haul.length > 0, "the haul is kept");
        assert.equal(state.result.xp, haulXp(Object.fromEntries(state.result.haul.map((e) => [e.itemId, e.quantity]))));
    });

    it("walking away out of Fatigue spends the tree too; with Fatigue left it waits", () => {
        const tired = play({ ...start("oak", ["careful-cut", "catch-breath"], { axe: "hatchet" }), fatigue: 1 }, "careful-cut");
        assert.equal(tired.result, null, "Catch Breath is still playable");
        assert.equal(stepForaging(tired, { type: "walkAway" }).result?.kind, "spent");
        const fresh = playN(start("oak", ["careful-cut"], { axe: "hatchet" }), "careful-cut", 2);
        assert.equal(stepForaging(fresh, { type: "walkAway" }).result?.kind, "walked");
    });
});

describe("replay", () => {
    it("the same seed and plays give the same Run", () => {
        const run = () => playN(start("pine", ["tap", "hack"], { axe: "foresters-axe", seed: 7 }), "hack", 5);
        assert.deepEqual(run(), run());
    });
});
