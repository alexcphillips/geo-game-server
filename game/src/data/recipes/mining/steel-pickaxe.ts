import type { Recipe } from "#geo/models";

// The only way to a tier 2 pick, which mines gold. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "steel-pickaxe",
    inputs: [
        { itemId: "iron-ore", quantity: 10 },
        { itemId: "coal", quantity: 8 },
    ],
    output: { itemId: "steel-pickaxe", quantity: 1 },
} satisfies Recipe;
