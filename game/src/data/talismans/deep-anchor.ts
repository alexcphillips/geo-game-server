import type { Talisman } from "#geo/models";

export default {
    id: "deep-anchor",
    name: "Deep Anchor",
    rarity: "epic",
    icon: "anchor",
    description: "Too heavy to carry. Somehow you manage.",
    modifiers: [{ stat: "fishingXp", kind: "percent", value: 0.1 }],
} satisfies Talisman;
