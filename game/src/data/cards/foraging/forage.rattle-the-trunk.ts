import type { Card } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass.
export default {
    id: "forage.rattle-the-trunk",
    name: "Rattle the Trunk",
    rarity: "common",
    icon: "tree-roots",
    description: "Something wakes up in there.",
    stats: [{ label: "Does", value: "Knock 2 grubs out of the bark." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "tend", fatigue: 1, wildlife: true, steps: [{ act: "rattle", grubs: 2 }] },
} satisfies Card;
