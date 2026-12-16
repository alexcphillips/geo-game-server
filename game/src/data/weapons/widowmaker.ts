import type { Weapon } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. Poison's own ticks are left out, as they count as the bearer's damage.
export default {
    id: "widowmaker",
    name: "Widowmaker",
    rarity: "epic",
    sellValue: 320,
    icon: "dripping-knife",
    description: "A queen's fang, ground to an edge. It knows where the venom went.",
    weapon: { type: "dagger", style: "melee" },
    modifiers: [{ stat: "attack", kind: "flat", value: 9 }],
    skills: [
        { skill: "slayer", level: 4 },
        { skill: "combat", level: 8 },
    ],
    effectText: ["30% more damage to Poisoned enemies"],
    effects: [
        {
            id: "widowmaker.finish",
            trigger: { event: "beforeDamage", as: "actor" },
            conditions: [
                { type: "hasStatus", who: "target", status: "poisoned" },
                { type: "not", condition: { type: "damageFromStatus" } },
            ],
            actions: [{ type: "modifyDamage", multiply: 1.3 }],
        },
    ],
} satisfies Weapon;
