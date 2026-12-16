import type { Ring } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "gamblers-band",
    name: "Gambler's Band",
    rarity: "rare",
    icon: "ring",
    description: "Heavier than it looks. Every wearer swears they were about to win.",
    modifiers: [
        {
            stat: "critChance",
            kind: "flat",
            value: 0.15
        },
        {
            stat: "maxHealth",
            kind: "flat",
            value: -15
        }
    ]
} satisfies Ring;
