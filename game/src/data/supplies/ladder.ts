import type { Supply } from "#geo/models";

export default {
    id: "ladder",
    name: "Ladder",
    rarity: "uncommon",
    icon: "ladder",
    description: "Sturdier than rope for a long climb. It stays where you leave it.",
    supply: { kind: "ladder", length: 10 },
    skills: [{ skill: "mining", level: 5 }],
} satisfies Supply;
