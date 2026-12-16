import type { Bait } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. Bloody Bait's chum, from a tree instead of a vendor.
export default {
    id: "grub-bait",
    name: "Grub Bait",
    rarity: "uncommon",
    icon: "maggot",
    description: "Fat grubs on a hook. They wriggle, and bigger things notice.",
    stats: [{ label: "Scent", value: "+2" }],
    effectText: ["Rare fish more likely for 2 casts"],
    scent: 2,
    sellValue: 4,
    chum: true,
} satisfies Bait;
