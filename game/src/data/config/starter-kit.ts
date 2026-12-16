import type { StarterKitConfig } from "#geo/models";

export default {
    items: [
        { itemId: "bronze-dagger", quantity: 1 },
        { itemId: "plank-shield", quantity: 1 },
        { itemId: "twig-rod", quantity: 1 },
        { itemId: "felling-axe", quantity: 1 },
        { itemId: "pickaxe", quantity: 1 },
        { itemId: "card.slash", quantity: 1 },
        { itemId: "card.double-slash", quantity: 1 },
        { itemId: "card.fish.reel", quantity: 1 },
        { itemId: "card.fish.slack", quantity: 1 },
        { itemId: "card.fish.tire", quantity: 1 },
        { itemId: "card.fish.gaff", quantity: 1 },
        { itemId: "card.farm.hold", quantity: 1 },
        { itemId: "card.farm.swat", quantity: 1 },
        { itemId: "card.farm.hand-pollinate", quantity: 1 },
        { itemId: "card.farm.read-sky", quantity: 1 },
        { itemId: "card.farm.smoke", quantity: 1 },
        // PLACEHOLDER foraging kit: chop, chop loudly, harvest, pick, rest.
        { itemId: "card.forage.hack", quantity: 1 },
        { itemId: "card.forage.gentle-hands", quantity: 1 },
        { itemId: "card.forage.heavy-swing", quantity: 1 },
        { itemId: "card.forage.catch-breath", quantity: 1 },
        { itemId: "card.forage.gentle-pick", quantity: 1 },
        // PLACEHOLDER mining kit: dig, dig far, look, follow ore, refuel; ropes are a Build. The smoke run may change it.
        { itemId: "card.steady-strike", quantity: 1 },
        { itemId: "card.echo-survey", quantity: 1 },
        { itemId: "card.trace-the-vein", quantity: 1 },
        { itemId: "card.long-drive", quantity: 1 },
        { itemId: "card.trim-the-lamp", quantity: 1 },
        { itemId: "wheat-seeds", quantity: 12 },
        { itemId: "carrot-seeds", quantity: 6 },
    ],
    // A loadout to fight in, one to fish in, one to forage in and one to mine in, tagged for auto-swap; the first is worn.
    loadouts: [
        { name: "Combat", autoFor: "combat", equip: { mainHand: "bronze-dagger", offHand: "plank-shield" } },
        { name: "Fishing", autoFor: "fishing", equip: { mainHand: "twig-rod" } },
        { name: "Foraging", autoFor: "foraging", equip: { mainHand: "felling-axe" } },
        { name: "Mining", autoFor: "mining", equip: { mainHand: "pickaxe" } },
    ],
    handSkills: ["combat", "fishing", "farming", "foraging", "mining"],
    lunchbox: [{ itemId: "bread", quantity: 5 }],
    bait: [{ itemId: "worm-bait", quantity: 20 }],
    supplies: [
        { itemId: "rope", quantity: 3 },
        { itemId: "lamp-oil", quantity: 3 },
        { itemId: "torch", quantity: 6 },
    ],
} satisfies StarterKitConfig;
