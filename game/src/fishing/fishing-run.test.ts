import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GeoFishingAction } from "@geo/shared";
import { CONTENT } from "../content";
import type { RodDef } from "../content/fishing";
import {
    biteRarities,
    biteWeights,
    timeOfDay,
    FishingRuleError,
    newFishingState,
    rollTier,
    stepFishing,
    type CastBait,
    type FishingSetup,
    type FishingState,
} from "./fishing-run";

function rod(itemId: string): RodDef {
    const item = CONTENT.items[itemId];
    assert.ok(item?.kind === "equipment" && item.rod, `${itemId} is a rod`);
    return { name: item.name, ...item.rod };
}
const setupWith = (r: RodDef): FishingSetup => ({ rod: r, power: r.power + 1, seaCreatureChance: 0, fish: CONTENT.fish, conditions: { time: "day", weather: "clear" } });
const setup = setupWith(rod("leviathan-rod"));
const twig = setupWith(rod("twig-rod"));
const hand = ["fish.reel", "fish.slack", "fish.steady", "fish.gaff"].map((cardId, i) => ({
    inventoryId: `inv-${i}`,
    itemId: `card.${cardId}`,
    cardId,
    chargesLeft: 40,
}));
const worm = { itemId: "worm-bait", chum: false, scent: 1 };

/** Plays a cast to its end: strike the bite, then a simple card policy. */
function playCast(start: FishingState, using: FishingSetup = setup, bait: CastBait = worm): FishingState {
    let state = stepFishing(start, { type: "cast" }, using, bait);
    for (let guard = 0; state.phase !== "over"; guard++) {
        assert.ok(guard < 200, `stuck in ${state.phase}`);
        let action: GeoFishingAction;
        if (state.phase === "waiting") action = { type: "strike" };
        else if (state.phase === "creature") action = { type: "cutLine" };
        else {
            const f = state.fight!;
            const pick = f.distance <= 2 ? "fish.gaff" : f.tension > f.zoneHigh ? "fish.slack" : "fish.reel";
            action = { type: "play", inventoryId: state.hand.find((c) => c.cardId === pick)!.inventoryId };
        }
        state = stepFishing(state, action, using);
    }
    return state;
}

/** Casts and strikes the bite: the phase it hooks into. */
function hook(start: FishingState, using: FishingSetup): FishingState {
    let state = stepFishing(start, { type: "cast" }, using, worm);
    if (state.phase === "waiting") state = stepFishing(state, { type: "strike" }, using);
    return state;
}

describe("fishing Run", () => {
    it("casts a bare hook without bait: commons only, no sea creatures, no quality", () => {
        const always = { ...setup, seaCreatureChance: 1 };
        for (let seed = 1; seed <= 10; seed++) {
            const state = playCast(newFishingState("calm", hand, seed), always, null);
            assert.equal(state.baitItemId, null);
            const result = state.result!;
            assert.equal(result.kind === "landed" || result.kind === "lost", true, `no sea creature on a bare hook (${result.kind})`);
            if (result.kind === "landed") {
                assert.equal(CONTENT.fish[result.fishId]?.rarity, "common");
                assert.equal(result.tier, null);
            }
        }
    });

    it("always ends a cast", () => {
        let state = newFishingState("calm", hand, 7);
        for (let i = 0; i < 10; i++) {
            state = playCast(state);
            assert.ok(state.result, "every cast ends in a result");
        }
    });

    it("is replayable from its seed", () => {
        const a = playCast(newFishingState("calm", hand, 42));
        const b = playCast(newFishingState("calm", hand, 42));
        assert.deepEqual(a, b);
    });

    it("spends a charge per card played", () => {
        let state = newFishingState("calm", hand, 3);
        state = stepFishing(state, { type: "cast" }, setup, worm);
        state = stepFishing(state, { type: "strike" }, setup);
        assert.equal(state.phase, "fight");
        const after = stepFishing(state, { type: "play", inventoryId: "inv-1" }, setup);
        assert.equal(after.hand[1]!.chargesLeft, 39);
        assert.equal(state.hand[1]!.chargesLeft, 40, "the stored state is never changed in place");
    });

    it("rolls no tier without Finesse, and never past the rod's best", () => {
        assert.equal(rollTier(0, "common", "ruby", 0.99), null);
        assert.equal(rollTier(100, "common", "silver", 0.99), "silver");
        assert.equal(rollTier(100, "common", null, 0.99), null, "a rod with no quality never grades a catch");
    });

    it("hooks only what the rod can handle, whatever the water", () => {
        assert.deepEqual(biteRarities("common"), ["common"]);
        assert.deepEqual(biteRarities("uncommon"), ["common", "uncommon"]);
        assert.deepEqual(biteRarities("legendary"), ["common", "uncommon", "rare", "epic", "legendary"]);

        for (let seed = 0; seed < 10; seed++) {
            const result = playCast(newFishingState("calm", hand, seed), twig).result!;
            if (result.kind !== "landed") continue;
            assert.notEqual(CONTENT.fish[result.fishId]?.rarity, "rare", "the Twig Rod hooks small fry");
            assert.equal(result.tier, null, "the Twig Rod never lands a quality catch");
        }
    });

    it("hooks a sea creature at the creature chance, and fighting it names the enemy", () => {
        const always = { ...setup, seaCreatureChance: 1 };
        const state = hook(newFishingState("calm", hand, 5), always);
        assert.equal(state.phase, "creature");
        assert.equal(state.creatureId, "kraken");
        assert.throws(() => stepFishing(state, { type: "play", inventoryId: "inv-0" }, always), FishingRuleError);

        const fought = stepFishing(state, { type: "fightCreature" }, always);
        assert.equal(fought.phase, "over");
        assert.deepEqual(fought.result, { kind: "creature", enemyId: "kraken" });
        assert.equal(stepFishing(state, { type: "cutLine" }, always).result?.kind, "lost");
    });

    it("hooks no sea creature at no chance", () => {
        for (let seed = 0; seed < 100; seed++) {
            assert.notEqual(hook(newFishingState("calm", hand, seed), setup).phase, "creature", "0% chance");
        }
    });

    it("tells the time of day by the player's clock", () => {
        const at = (hour: number) => Date.UTC(2026, 0, 1, hour, 30);
        assert.equal(timeOfDay(at(3)), "night");
        assert.equal(timeOfDay(at(6)), "dawn");
        assert.equal(timeOfDay(at(12)), "day");
        assert.equal(timeOfDay(at(18)), "dusk");
        assert.equal(timeOfDay(at(22)), "night");
        assert.equal(timeOfDay(at(12), -6 * 60), "dawn", "noon UTC is 6:30 six hours west");
    });

    it("bites only fish that suit the time and weather", () => {
        const greenheart = setupWith(rod("greenheart-rod"));
        const ids = (s: FishingSetup) => biteWeights({ activity: "calm", baitItemId: "worm-bait", scent: 1 }, s).map(([fish]) => fish.id);
        assert.ok(!ids(greenheart).includes("catfish"), "no catfish by day");
        assert.ok(ids({ ...greenheart, conditions: { time: "night", weather: "clear" } }).includes("catfish"));
        assert.ok(!ids(greenheart).includes("zander"));
        assert.ok(ids(greenheart).includes("carp"), "carp in the clear day");
        assert.ok(!ids({ ...greenheart, conditions: { time: "day", weather: "rain" } }).includes("carp"));
    });

    it("draws rarer fish with stronger bait, and the fish a bait suits", () => {
        const night = { ...setupWith(rod("greenheart-rod")), conditions: { time: "night" as const, weather: "clear" as const } };
        const share = (baitItemId: string, scent: number, pick: (id: string) => boolean) => {
            const weights = biteWeights({ activity: "calm", baitItemId, scent }, night);
            const total = weights.reduce((sum, [, w]) => sum + w, 0);
            return weights.filter(([fish]) => pick(fish.id)).reduce((sum, [, w]) => sum + w, 0) / total;
        };
        const rare = (id: string) => CONTENT.fish[id]?.rarity === "rare";
        assert.ok(share("bloody-bait", 3, rare) > share("worm-bait", 1, rare), "Scent makes rarer bites likelier");
        assert.ok(share("grub-bait", 2, (id) => id === "catfish") > share("worm-bait", 2, (id) => id === "catfish"), "catfish go for grubs");
    });

    it("draws rarer fish at livelier spots, and any water bites every rarity the rod allows", () => {
        const leviathan = setupWith(rod("leviathan-rod"));
        const share = (activity: "calm" | "rippling" | "active" | "frenzied", pick: (rarity: string) => boolean) => {
            const weights = biteWeights({ activity, baitItemId: "worm-bait", scent: 1 }, leviathan);
            const total = weights.reduce((sum, [, w]) => sum + w, 0);
            return weights.filter(([fish]) => pick(fish.rarity)).reduce((sum, [, w]) => sum + w, 0) / total;
        };
        const rarer = (rarity: string) => rarity !== "common";
        assert.ok(share("frenzied", rarer) > share("active", rarer), "Frenzied beats Active");
        assert.ok(share("active", rarer) > share("calm", rarer), "Active beats Calm");
        const biting = new Set(biteWeights({ activity: "calm", baitItemId: "worm-bait", scent: 1 }, leviathan).map(([fish]) => fish.rarity));
        assert.ok(biting.size > 2, `a calm spot still bites past uncommon (${[...biting].join(", ")})`);
        assert.equal(biteWeights({ baitItemId: "worm-bait", scent: 1 }, leviathan).length > 0, true, "a Run saved without activity fishes as calm");
    });

    it("lets the Twig Rod stretch to an uncommon now and then", () => {
        const weights = biteWeights({ activity: "calm", baitItemId: "worm-bait", scent: 1 }, twig);
        const total = weights.reduce((sum, [, w]) => sum + w, 0);
        const uncommon = weights.filter(([fish]) => fish.rarity === "uncommon").reduce((sum, [, w]) => sum + w, 0);
        assert.ok(uncommon > 0 && uncommon / total < 0.15, `uncommons are ${uncommon / total}`);
        assert.ok(biteWeights({ activity: "calm", baitItemId: null, scent: 0 }, twig).every(([fish]) => fish.rarity === "common"), "a bare hook stays commons only");
    });

    describe("traits", () => {
        /** A fight against `fishId` with its next move set. */
        function fighting(fishId: string, intent: "run" | "jump" | "dive", tension: number): FishingState {
            const state = hook(newFishingState("calm", hand, 11), setup);
            assert.equal(state.phase, "fight");
            return { ...state, fishId, fight: { ...state.fight!, tension, intents: [intent, "rest", "rest", "rest"], statuses: { ...state.fight!.statuses, hooked: 0 } } };
        }
        const play = (state: FishingState, cardId: string) => stepFishing(state, { type: "play", inventoryId: state.hand.find((c) => c.cardId === cardId)!.inventoryId }, setup);

        it("an Acrobat throws the hook jumping on a slack line", () => {
            const lost = play(fighting("trout", "jump", 6), "fish.steady");
            assert.equal(lost.result?.kind, "lost");
            assert.equal(play(fighting("perch", "jump", 6), "fish.steady").phase, "fight", "a perch isn't an acrobat");
        });

        it("a Skittish fish left straining Runs next", () => {
            const after = play(fighting("perch", "run", setup.rod.line * 0.7), "fish.steady");
            assert.equal(after.phase, "fight");
            assert.equal(after.fight!.intents[0], "run");
        });

        it("a Bulldog's Dive takes back three times the line", () => {
            const carp = fighting("carp", "dive", 8);
            const pike = fighting("pike", "dive", 8);
            const gain = (s: FishingState) => play(s, "fish.slack").fight!.distance - s.fight!.distance;
            assert.equal(gain(carp) - 1, 3 * (gain(pike) - 1));
        });
    });
});
