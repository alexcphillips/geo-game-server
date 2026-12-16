import type { Recipe } from "#geo/models";

// Grubs the woodpecker didn't get. PLACEHOLDER numbers, until a balance pass.
export default {
    id: "grub-bait",
    inputs: [{ itemId: "grubs", quantity: 5 }],
    output: { itemId: "grub-bait", quantity: 1 },
} satisfies Recipe;
