import type { Recipe } from "#geo/models";

// The only tier 3 pick, which mines titanium and rubies. Its own rubies come from geodes and depth chests. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "ruby-pickaxe",
    inputs: [
        { itemId: "steel-pickaxe", quantity: 1 },
        { itemId: "ruby", quantity: 3 },
        { itemId: "gold-ore", quantity: 8 },
    ],
    output: { itemId: "ruby-pickaxe", quantity: 1 },
} satisfies Recipe;
