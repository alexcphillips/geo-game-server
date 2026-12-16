import type { Weapon } from "#geo/models";

export default {
    id: "shellbreaker-mace",
    name: "Shellbreaker Mace",
    rarity: "rare",
    icon: "dripping-knife",
    description: "A knot of shell on an iron haft. Made to open things that stay shut.",
    weapon: { type: "mace", style: "melee" },
    modifiers: [
        { stat: "attack", kind: "flat", value: 7 },
        { stat: "armorPen", kind: "flat", value: 3 },
    ],
    skills: [{ skill: "combat", level: 5 }],
} satisfies Weapon;
