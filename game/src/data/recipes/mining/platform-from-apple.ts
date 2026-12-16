import type { Recipe } from "#geo/models";

// Mining platforms from any standard log, 1:1.
export default {
    id: "platform-from-apple",
    inputs: [{ itemId: "apple-log", quantity: 1 }],
    output: { itemId: "platform", quantity: 1 },
} satisfies Recipe;
