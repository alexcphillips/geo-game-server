import type { Vendor } from "#geo/models";

// PLACEHOLDER: prices until the balance pass.
export default {
    id: "prospector",
    name: "Prospector",
    icon: "mining-helmet",
    description: "Rope, oil, powder, and a warning about the deep you won't listen to.",
    sells: [
        { itemId: "lamp-oil", price: 6, tab: "Supplies" },
        { itemId: "rope", price: 8, tab: "Supplies" },
        { itemId: "torch", price: 6, tab: "Supplies" },
        { itemId: "platform", price: 10, tab: "Supplies" },
        { itemId: "ladder", price: 30, tab: "Supplies" },
        { itemId: "minecart-rail", price: 60, tab: "Supplies" },
        { itemId: "lift-kit", price: 200, tab: "Supplies" },
        { itemId: "demolition-charge", price: 40, tab: "Supplies" },
        { itemId: "precision-charge", price: 120, tab: "Supplies" },
        { itemId: "card.steady-strike", price: 40 },
        { itemId: "card.echo-survey", price: 60 },
        { itemId: "card.trim-the-lamp", price: 40 },
        { itemId: "card.catch-your-breath", price: 60 },
        { itemId: "card.trace-the-vein", price: 80 },
        { itemId: "card.sample-core", price: 80 },
        { itemId: "card.long-drive", price: 120 },
        { itemId: "card.pry-the-seam", price: 150 },
        { itemId: "card.breach", price: 150 },
        { itemId: "card.bring-down-the-roof", price: 150 },
        { itemId: "card.sift-the-seam", price: 400 },
    ],
} satisfies Vendor;
