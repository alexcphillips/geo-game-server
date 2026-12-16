import type { Card } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "forage.train-the-ivy",
    name: "Train the Ivy",
    rarity: "uncommon",
    icon: "vine-leaf",
    description: "It goes where you lead it.",
    stats: [{ label: "Does", value: "Move the ivy over the canopy, bark, fungus or grubs. Nothing on the tree can touch what it covers, and nor can you." }],
    skill: "foraging",
    maxCharges: 30,
    targets: "self",
    forage: { family: "tend", fatigue: 0, wildlife: true, steps: [{ act: "wrap" }] },
} satisfies Card;
