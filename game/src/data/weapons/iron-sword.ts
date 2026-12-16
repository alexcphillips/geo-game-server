import type { Weapon } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "iron-sword",
    name: "Iron Sword",
    rarity: "uncommon",
    icon: "broadsword",
    description: "Straight, sharp and honest. The first blade you'd trust.",
    weapon: {
        type: "sword",
        style: "melee"
    },
    modifiers: [
        {
            stat: "attack",
            kind: "flat",
            value: 4
        }
    ],
    unlocksCards: [
        "quick-slash"
    ],
    skills: [
        {
            skill: "combat",
            level: 3
        }
    ],
    sellValue: 40
} satisfies Weapon;
