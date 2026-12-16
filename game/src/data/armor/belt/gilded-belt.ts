import type { Armor } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "gilded-belt",
    name: "Gilded Belt",
    rarity: "rare",
    icon: "belt",
    description: "Holds up nothing but your reputation. Coins seem to find it.",
    slot: "belt",
    modifiers: [
        {
            stat: "coinDrops",
            kind: "percent",
            value: 0.25
        }
    ]
} satisfies Armor;
