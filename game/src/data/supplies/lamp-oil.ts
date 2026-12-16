import type { Supply } from "#geo/models";

export default {
    id: "lamp-oil",
    name: "Lamp Oil",
    rarity: "common",
    sellValue: 2,
    icon: "lantern-flame",
    description: "A flask of oil for the lamp. More light, longer underground.",
    supply: { kind: "fuel", light: 20 },
} satisfies Supply;
