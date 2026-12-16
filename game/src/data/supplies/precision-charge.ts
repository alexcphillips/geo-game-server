import type { Supply } from "#geo/models";

export default {
    id: "precision-charge",
    name: "Precision Charge",
    rarity: "rare",
    icon: "smoke-bomb",
    description: "A shaped charge. Blasts open the rock and leaves the ore in it whole.",
    supply: { kind: "charge", capability: "precision", noise: 1 },
} satisfies Supply;
