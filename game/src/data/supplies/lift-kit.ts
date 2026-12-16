import type { Supply } from "#geo/models";

// PLACEHOLDER: length and level until the balance pass.
export default {
    id: "lift-kit",
    name: "Lift Kit",
    rarity: "rare",
    icon: "elevator",
    description: "Cable, a winch and a cage. Run it up or down a shaft and ride it end to end.",
    supply: { kind: "lift", length: 20 },
    skills: [{ skill: "mining", level: 20 }],
} satisfies Supply;
