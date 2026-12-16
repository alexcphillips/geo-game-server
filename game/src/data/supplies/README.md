# Supplies

Lamp oil, charges, ropes, ladders, torches and transport kits: packed at camp like the lunchbox and
used up in a cave Run. They're consumables, stacking like bait.

They're packed into supply slots at camp (`PUT /geo/me/supplies/:slot`),
slotted like bait: a stack of one supply per slot. A cave Run brings
everything packed, and a play takes one from the pack. Dying in a cave
doesn't take them.

## Fields

Model: `Supply` in `#geo/models` (`content/models.ts`).

Plus the [fields every item has](../README.md#fields-every-item-has).

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `stackSize` | whole number ≥ 1 | no | Default 99. |
| `supply` | one of the kinds below | yes | What it does in a cave. Its numbers become rows on the item page. |
| `skills` | list of `{ skill, level }` | no | Levels needed to pack it, e.g. `[{ skill: "mining", level: 10 }]`. How each stage's transport unlocks. Default none. |

| Kind | Fields | What it does |
| --- | --- | --- |
| `fuel` | `light` | Lamp light it adds. |
| `charge` | `capability`, `noise` | Used up by a card with `mine.uses: "charge"` (Breach). `capability` (`config/mining.ts`, e.g. `demolition`, `precision`) is what it breaks; `noise` draws creatures. |
| `rope`, `ladder` | `length` | Laid with the Build action (no card): hangs straight down from a tile next to the player, `length` tiles. A rope aimed at the tile above is thrown up instead: from the player's tile to the first roof or lip of a hole within `length` tiles, else refused and kept. It stays where it's placed. |
| `torch` | none | Set with the Build action (no card) in an open, dry tile where the player stands or next to them, with rock beside, under or over it. It lights `run.torch.radius` tiles round it (`config/mining.ts`) like the lamp: known for good, with glints of buried ore. With the lamp out, its light is walked at no HP. It holds nobody up, and it stays. |
| `rail`, `lift` | `length` | Transport, laid with the Build action (no card): a rail along the floor, a lift up or down a shaft, `length` tiles. A line is ridden from one end to another, instantly and for nothing, even in the dark. It stays, and ore under it doesn't regrow. |

## Example

```ts
import type { Supply } from "#geo/models";

export default {
    id: "demolition-charge",
    name: "Demolition Charge",
    rarity: "uncommon",
    icon: "dynamite",
    description: "Blows a hole in anything short of the toughest ore. Everything down here hears it.",
    supply: { kind: "charge", capability: "demolition", noise: 3 },
} satisfies Supply;
```
