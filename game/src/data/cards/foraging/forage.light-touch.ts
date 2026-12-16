import type { Card } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "forage.light-touch",
    name: "Light Touch",
    rarity: "uncommon",
    icon: "hand",
    description: "Take some. Leave some.",
    stats: [{ label: "Does", value: "Harvest half of something living on the tree and leave the rest to grow." }],
    skill: "foraging",
    maxCharges: 30,
    targets: "self",
    forage: { family: "tend", fatigue: 1, wildlife: true, steps: [{ act: "harvest", share: 0.5 }] },
} satisfies Card;
