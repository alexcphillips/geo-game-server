import type { Card } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "forage.honey-slather",
    name: "Honey Slather",
    rarity: "rare",
    icon: "honeycomb",
    description: "Sticky, golden, and the fungus loves it.",
    stats: [{ label: "Does", value: "Slather 2 honey on the fungus, from the hive if it has enough, else from this Run. Harvesting it then rolls for something rare." }],
    skill: "foraging",
    maxCharges: 20,
    targets: "self",
    forage: { family: "tend", fatigue: 1, wildlife: true, steps: [{ act: "honey", cost: 2 }] },
} satisfies Card;
