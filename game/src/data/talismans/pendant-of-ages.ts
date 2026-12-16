import type { Talisman } from "#geo/models";

export default {
    id: "pendant-of-ages",
    name: "Pendant of Ages",
    rarity: "legendary",
    icon: "gem-pendant",
    description: "Older than the town. Older than the hill the town sits on.",
    modifiers: [{ stat: "allSkillXp", kind: "percent", value: 0.05 }],
} satisfies Talisman;
