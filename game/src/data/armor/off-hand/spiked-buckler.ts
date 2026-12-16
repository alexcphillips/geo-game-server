import type { Armor } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "spiked-buckler",
    name: "Spiked Buckler",
    rarity: "uncommon",
    icon: "round-shield",
    description: "A plank shield with iron where it hurts.",
    slot: "offHand",
    offHand: {
        type: "shield"
    },
    modifiers: [
        {
            stat: "defense",
            kind: "flat",
            value: 1
        },
        {
            stat: "counterChance",
            kind: "flat",
            value: 0.2
        }
    ],
    skills: [
        {
            skill: "combat",
            level: 3
        }
    ],
    sellValue: 30
} satisfies Armor;
