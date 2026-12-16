import type { Card } from "#geo/models";

export default {
    id: "quick-slash",
    name: "Quick Slash",
    rarity: "common",
    icon: "pointy-sword",
    description: "One fast, clean cut. It takes a proper sword.",
    stats: [{ label: "Damage", value: "130% of Attack" }],
    skill: "combat",
    maxCharges: 30,
    cooldown: 1,
    targets: "enemy",
    requiresWeapon: ["sword"],
    actions: [{ type: "attack", to: "other", amount: { stat: "attack", multiplier: 1.3 }, delivery: "melee" }],
} satisfies Card;
