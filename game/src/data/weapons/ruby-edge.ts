import type { Weapon } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. Status ticks count as the bearer's own damage, so they're left out.
export default {
    id: "ruby-edge",
    name: "Ruby Edge",
    rarity: "epic",
    icon: "broadsword",
    description: "Rubies set along an iron blade. They glow when something is close to dying.",
    weapon: {
        type: "sword",
        style: "melee"
    },
    modifiers: [
        {
            stat: "attack",
            kind: "flat",
            value: 7
        }
    ],
    unlocksCards: [
        "quick-slash"
    ],
    skills: [
        {
            skill: "combat",
            level: 8
        }
    ],
    effectText: [
        "25% more damage to enemies at half health or below"
    ],
    effects: [
        {
            id: "ruby-edge.finisher",
            trigger: {
                event: "beforeDamage",
                as: "actor"
            },
            conditions: [
                {
                    type: "healthBelow",
                    who: "target",
                    fraction: 0.5
                },
                {
                    type: "not",
                    condition: {
                        type: "damageFromStatus"
                    }
                }
            ],
            actions: [
                {
                    type: "modifyDamage",
                    multiply: 1.25
                }
            ]
        }
    ]
} satisfies Weapon;
