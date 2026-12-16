import type { Talisman } from "#geo/models";

export default {
    id: "bone-bead",
    name: "Bone Bead",
    rarity: "common",
    icon: "necklace",
    description: "One bead per kill, traditionally. This one's a start.",
    modifiers: [{ stat: "slayerXp", kind: "percent", value: 0.02 }],
} satisfies Talisman;
