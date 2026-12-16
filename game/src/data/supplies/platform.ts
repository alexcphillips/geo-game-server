import type { Supply } from "#geo/models";

// PLACEHOLDER: length until the balance pass.
export default {
    id: "platform",
    name: "Platform",
    rarity: "common",
    sellValue: 2,
    icon: "wood-beam",
    description: "Planks to lay across open air: a bridge over a drop, or stairs out of a cavern with nothing to hold. Drop through when you mean to.",
    supply: { kind: "platform", length: 8 },
} satisfies Supply;
