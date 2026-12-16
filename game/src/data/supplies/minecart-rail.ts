import type { Supply } from "#geo/models";

// PLACEHOLDER: length and level until the balance pass.
export default {
    id: "minecart-rail",
    name: "Minecart Rail",
    rarity: "uncommon",
    icon: "mine-wagon",
    description: "A stretch of track and a cart to ride it. Lay it along the floor and the long walk back is a short ride.",
    supply: { kind: "rail", length: 12 },
    skills: [{ skill: "mining", level: 10 }],
} satisfies Supply;
