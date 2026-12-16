import type { Talisman } from "#geo/models";

export default {
    id: "bird-claw",
    name: "Bird Claw",
    rarity: "uncommon",
    icon: "bird-claw",
    description: "Grips anything, lets go of nothing.",
    modifiers: [{ stat: "foragingXp", kind: "percent", value: 0.04 }],
} satisfies Talisman;
