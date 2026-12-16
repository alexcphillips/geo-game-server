import type { Supply } from "#geo/models";

export default {
    id: "rope",
    name: "Rope",
    rarity: "common",
    sellValue: 3,
    icon: "rope-coil",
    description: "Hang it down a drop, or throw it up out of a pit to catch on the roof or the lip of a hole. It stays where you leave it.",
    supply: { kind: "rope", length: 6 },
} satisfies Supply;
