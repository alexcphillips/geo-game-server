import type { Ring } from "#geo/models";

// PLACEHOLDER numbers, until a balance pass. Only from brood bosses' chests.
export default {
    id: "weavers-band",
    name: "Weaver's Band",
    rarity: "rare",
    icon: "ring",
    description: "Silk wound so tight it rings like metal.",
    effectText: ["Your hits have a 25% chance to Poison"],
    effects: [
        {
            id: "weavers-band.poison",
            trigger: { event: "attacked", as: "actor" },
            chance: 0.25,
            actions: [{ type: "applyStatus", to: "target", status: "poisoned" }],
        },
    ],
} satisfies Ring;
