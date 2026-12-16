import type { Card } from "#geo/models";

// PLACEHOLDER: a basic card from the foraging prototype; the sim sets its numbers.
export default {
    id: "forage.gentle-hands",
    name: "Gentle Hands",
    rarity: "uncommon",
    icon: "palm",
    description: "No sudden moves.",
    stats: [{ label: "Does", value: "Harvest all of one thing: the hive, a fungus, the rot, grubs, ivy, a squirrel's stash or an open hollow." }],
    skill: "foraging",
    maxCharges: 30,
    targets: "self",
    forage: { family: "strip", fatigue: 1, wildlife: true, steps: [{ act: "harvest" }] },
} satisfies Card;
