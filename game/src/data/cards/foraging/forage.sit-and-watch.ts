import type { Card } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "forage.sit-and-watch",
    name: "Sit and Watch",
    rarity: "common",
    icon: "eyeball",
    description: "Stay still long enough and the tree forgets you.",
    stats: [{ label: "Does", value: "Everything living on the tree takes an extra turn." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "tend", fatigue: 1, steps: [{ act: "watch", turns: 1 }] },
} satisfies Card;
