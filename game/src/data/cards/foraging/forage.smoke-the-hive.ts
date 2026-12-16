import type { Card } from "#geo/models";

// PLACEHOLDER: the sim sets its numbers.
export default {
    id: "forage.smoke-the-hive",
    name: "Smoke the Hive",
    rarity: "common",
    icon: "smoke-bomb",
    description: "A smouldering bundle of leaves.",
    stats: [{ label: "Does", value: "Calm the bees for 2 turns: they won't swarm, and harvesting the hive costs no extra Fatigue." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "strip", fatigue: 1, wildlife: true, steps: [{ act: "smoke", turns: 2 }] },
} satisfies Card;
