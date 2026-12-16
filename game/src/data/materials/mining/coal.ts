import type { Material } from "#geo/models";

export default {
    id: "coal",
    name: "Coal",
    rarity: "common",
    icon: "coal-pile",
    description: "Burns hot and long. The smelter's favourite.",
    skill: "mining",
    // PLACEHOLDER: pack weights until the starter-card smoke run.
    weight: 1,
} satisfies Material;
