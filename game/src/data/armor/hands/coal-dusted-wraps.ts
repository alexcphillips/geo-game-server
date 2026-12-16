import type { Armor } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "coal-dusted-wraps",
    name: "Coal-Dusted Wraps",
    rarity: "rare",
    icon: "gauntlet",
    description: "Slime-cured wraps, rubbed black with coal. One good spark is all it takes.",
    slot: "hands",
    modifiers: [
        {
            stat: "attack",
            kind: "flat",
            value: 2
        }
    ],
    skills: [
        {
            skill: "combat",
            level: 4
        }
    ],
    effectText: [
        "Critical hits set the target Burning"
    ],
    effects: [
        {
            id: "coal-dusted-wraps.spark",
            trigger: {
                event: "damageTaken",
                as: "actor"
            },
            conditions: [
                {
                    type: "crit"
                }
            ],
            actions: [
                {
                    type: "applyStatus",
                    to: "target",
                    status: "burning"
                }
            ]
        }
    ]
} satisfies Armor;
