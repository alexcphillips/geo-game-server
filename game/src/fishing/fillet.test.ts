import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GEO_QUALITY_TIERS } from "@geo/shared";
import { FILLET } from "../content";
import { qualityFish, rollFillet } from "./fillet";

describe("fillet", () => {
    it("knows a quality fish and the regular fish it's cut into", () => {
        assert.deepEqual(qualityFish("fish.salmon.silver"), { tier: "silver", regularItemId: "fish.salmon" });
        assert.equal(qualityFish("fish.salmon"), null);
        assert.equal(qualityFish("worm-bait"), null);
        assert.equal(qualityFish("nothing"), null);
    });

    it("rolls every fish between the tier's min and max", () => {
        for (const tier of GEO_QUALITY_TIERS) {
            assert.equal(rollFillet(tier, 3, () => 0), FILLET[tier].min * 3);
            assert.equal(rollFillet(tier, 3, (max) => max - 1), FILLET[tier].max * 3);
        }
        let next = 0;
        assert.equal(rollFillet("bronze", 2, () => next++), FILLET.bronze.min * 2 + 1, "each fish its own roll");
    });

    it("never gives a higher tier less", () => {
        for (let i = 1; i < GEO_QUALITY_TIERS.length; i++) {
            const lower = FILLET[GEO_QUALITY_TIERS[i - 1]!];
            const higher = FILLET[GEO_QUALITY_TIERS[i]!];
            assert.ok(higher.min > lower.min && higher.max > lower.max);
        }
    });
});
