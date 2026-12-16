# Axes

Foraging axes, held in the main hand like rods (an axe is no weapon, so
fights with one in hand are fought with fists). An axe decides which
foraging cards a Run can play: a card's `forage.axeTag` must be one of the
axe's `tags`, and a card with no tag plays with any axe. The axe is locked
once a Run starts. They are sidegrades, each good at something else, not a
ladder of better and better axes.


## Fields

Model: `Axe` in `#geo/models` (`content/models.ts`).

Plus the [fields every item has](../README.md#fields-every-item-has).

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `axe.tags` | list of `chop` `heavy` `notch` `strip` `careful` `tap` | yes | The foraging card tags it plays. |
| `axe.chop` | whole number ≥ 0 | no | Extra Integrity damage on every chop. Default 0. |
| `axe.strip` | whole number ≥ 0 | no | Extra pieces each Strip card takes. Default 0. |
| `axe.tap` | whole number ≥ 0 | no | Extra resin each turn while tapped. Default 0. |
| `modifiers` | list of [modifiers](../EFFECTS.md#modifiers) | no | Stats while worn, e.g. `foragingFortune`. |
| `skills` | list of `{ skill, level }` | no | Skill levels needed to equip it. |

## Example

```ts
import type { Axe } from "#geo/models";

export default {
    id: "hatchet",
    name: "Hatchet",
    rarity: "uncommon",
    icon: "hatchet",
    description: "Light and precise, for peeling and careful cuts.",
    axe: { tags: ["chop", "strip", "careful"], strip: 1 },
    sellValue: 40,
} satisfies Axe;
```
