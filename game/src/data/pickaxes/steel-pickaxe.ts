import type { Pickaxe } from "#geo/models";

export default {
    id: "steel-pickaxe",
    name: "Steel Pickaxe",
    rarity: "uncommon",
    icon: "mining",
    description: "Heavy and hard-tipped. Bites into gold without a charge.",
    pickaxe: { tier: 2 },
    sellValue: 60,
} satisfies Pickaxe;
