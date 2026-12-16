import type { Supply } from "#geo/models";

export default {
    id: "demolition-charge",
    name: "Demolition Charge",
    rarity: "uncommon",
    icon: "dynamite",
    description: "Blows a hole in anything short of the toughest ore. Everything down here hears it.",
    supply: { kind: "charge", capability: "demolition", noise: 3 },
} satisfies Supply;
