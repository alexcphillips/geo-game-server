import type { Pickaxe } from "#geo/models";

export default {
    id: "pickaxe",
    name: "Pickaxe",
    rarity: "common",
    icon: "mining",
    description: "A plain iron pick. Rock gives way; gold laughs at it.",
    pickaxe: { tier: 1 },
    sellValue: 15,
} satisfies Pickaxe;
