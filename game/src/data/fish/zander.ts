import type { Fish } from "#geo/models";

export default {
    id: "zander",
    name: "Zander",
    rarity: "uncommon",
    icon: "salmon",
    description: "Glassy-eyed and night-hungry. It hunts what hides.",
    stamina: 5,
    strength: 1.05,
    distance: 6,
    moves: { run: 3, thrash: 2, dive: 2, rest: 2, jump: 0 },
    traits: ["skittish"],
    times: ["dusk", "night"],
    xp: 25,
} satisfies Fish;
