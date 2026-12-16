import type { Card } from "#geo/models";

// PLACEHOLDER: light and charges until the balance pass.
export default {
    id: "bring-down-the-roof",
    name: "Bring Down the Roof",
    rarity: "uncommon",
    icon: "heavy-fall",
    description: "Crack the rock so it comes down where you want it. Mind your head.",
    stats: [{ label: "Does", value: "Pick the rock within 1 of a tile up to 3 away into rubble, which falls. Ore stays put." }],
    skill: "mining",
    maxCharges: 40,
    targets: "self",
    mine: { category: "hazard", light: 3, footprint: { shape: "radius", radius: 1, range: 3 }, dig: "pick", leaves: "rubble" },
} satisfies Card;
