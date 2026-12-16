import type { Vendor } from "#geo/models";

// PLACEHOLDER: prices until the balance pass.
export default {
    id: "woodcutter",
    name: "Woodcutter",
    icon: "wood-axe",
    description: "Knows every tree in the county, and which ones bite.",
    sells: [
        { itemId: "felling-axe", price: 50, tab: "Axes" },
        { itemId: "hatchet", price: 150, tab: "Axes" },
        { itemId: "foresters-axe", price: 150, tab: "Axes" },
        { itemId: "card.forage.hack", price: 40, tab: "Cards" },
        { itemId: "card.forage.gentle-hands", price: 60, tab: "Cards" },
        { itemId: "card.forage.gentle-pick", price: 40, tab: "Cards" },
        { itemId: "card.forage.catch-breath", price: 40, tab: "Cards" },
        { itemId: "card.forage.sit-and-watch", price: 40, tab: "Cards" },
        { itemId: "card.forage.undercut", price: 40, tab: "Cards" },
        { itemId: "card.forage.peel-bark", price: 40, tab: "Cards" },
        { itemId: "card.forage.tap", price: 40, tab: "Cards" },
        { itemId: "card.forage.smoke-the-hive", price: 40, tab: "Cards" },
        { itemId: "card.forage.rattle-the-trunk", price: 40, tab: "Cards" },
        { itemId: "card.forage.heavy-swing", price: 80, tab: "Cards" },
        { itemId: "card.forage.twin-strokes", price: 80, tab: "Cards" },
        { itemId: "card.forage.light-touch", price: 100, tab: "Cards" },
        { itemId: "card.forage.careful-cut", price: 100, tab: "Cards" },
        { itemId: "card.forage.train-the-ivy", price: 100, tab: "Cards" },
        { itemId: "card.forage.knock-on-wood", price: 250, tab: "Cards" },
        { itemId: "card.forage.clean-fell", price: 300, tab: "Cards" },
        { itemId: "card.forage.honey-slather", price: 300, tab: "Cards" },
    ],
} satisfies Vendor;
