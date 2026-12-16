# Pickaxes

Mining pickaxes, held in the main hand like rods and axes (a pickaxe is no
weapon, so fights with one in hand are fought with fists). A pickaxe gives
mining cards the `pick` capability: a card with `mine.dig: "pick"` breaks
any rock in its footprint, and ore whose deposit `tier` is at most the
pickaxe's tier (set per deposit in [caves](../caves/README.md)). Rock has no
tier: any pickaxe digs it. Without a pickaxe, pick cards
can't be played; bare-hands (`clear`) and charge cards still can. The tier
is fixed when a Run starts.

`capabilities.pick.breaks` in `config/mining.ts` is the highest tier a
pickaxe may have, and is no more than the strongest charge's. Bedrock never breaks.

## Fields

Model: `Pickaxe` in `#geo/models` (`content/models.ts`).

Plus the [fields every item has](../README.md#fields-every-item-has).

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `pickaxe.tier` | whole number ≥ 1 | yes | The toughest ore it breaks (a deposit's `tier`). At most `capabilities.pick.breaks`. |
| `modifiers` | list of [modifiers](../EFFECTS.md#modifiers) | no | Stats while worn. |
| `skills` | list of `{ skill, level }` | no | Skill levels needed to equip it. |

## Example

```ts
import type { Pickaxe } from "#geo/models";

export default {
    id: "steel-pickaxe",
    name: "Steel Pickaxe",
    rarity: "uncommon",
    icon: "mining",
    description: "Heavy and hard-tipped. Bites into gold without a charge.",
    pickaxe: { tier: 2 },
    sellValue: 60,
} satisfies Pickaxe;
```
