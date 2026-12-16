# Caves

Cave types for mining Runs, picked at any mining hotspot. Each player has
one cave of each type, side-on and tile by tile. It persists and generates
more as they dig deeper or toward an edge. Everything a cave gives is an
ordinary item with its own file, ores in `materials/mining/`.

A cave is built chunk by chunk from the player's cave seed: noise opens
caverns and winding tunnels and fills the rock from each band's mix, set
pieces are stamped over it, and the entrance sits at the top. Only what the
player changes is stored. Generation numbers are in
[config/mining.ts](../config/README.md#miningts).

Mining an ore tile gives its deposit: which item is fixed per tile by the
cave seed, how many is rolled from `quantity`, with Mining Fortune on top.
The tile refills with the same deposit after `regrowHours`, even in a dug
tunnel. Every ore tile mined may also turn up one of the band's `finds`,
carried unopened and opened on its `opens` table when the player walks
out. Dying loses the haul and the finds. The find itself is never given.


## Fields

Model: `CaveType` in `#geo/models` (`content/models.ts`).

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `id`, `name`, `description` | text | yes | As for any entry. |
| `role` | text | yes | What it's best for, shown in the picker. |
| `exposure` | `heat` `cold` `gas` | yes | What wears you down here (named in `config/mining.ts`). |
| `bands` | list | yes | The cave by depth, shallowest first (below). |
| `entrance` | set-piece id | yes | The [set piece](../set-pieces/README.md) at the top of the cave, with an `@` on its top line where the player starts. |
| `setPieces` | list of `{ id, weight, fromDepth }` | no | [Set pieces](../set-pieces/README.md) a chunk may hold: a weighted pick among those whose `fromDepth` the chunk's top is at or below. Default none. |
| `depthChests` | list of `{ depth, pools }` | no | A chest the first time a Run reaches each `depth` (tiles down), shallowest first. It weighs nothing and opens on `pools` (like `finds`' `opens`) when the player walks out; die and it's there again next Run. Once each per player. Default none. |

Each band:

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `name` | text | yes | Shown in the app, e.g. `Upper tunnels`. |
| `fromDepth` | whole number ≥ 0 | yes | Tiles below the entrance where it starts. The first is 0, each later one deeper. |
| `exposure` | number ≥ 0 | no | Exposure gained each card play while here. Default 0. |
| `deposits` | list of `{ itemId, weight, quantity: { min, max }, xp, tier?, regrowHours? }` | yes | What an ore tile here holds: one weighted pick. Mining materials only. `xp`: Mining XP for each tile mined. `tier`: how tough the ore is, the [pickaxe](../pickaxes/README.md) tier (or charge) needed to take it; default 1. Only ore has a tier: rock breaks to any tool. `regrowHours` defaults to `run.regrowHours` in config/mining.ts. |
| `finds` | list of `{ itemId, chance, opens }` | no | Special finds, each a `chance` (0–1) with every ore tile mined here. `itemId` is a mining material that isn't also a deposit here; `opens` is a list of pools like an enemy's chests (`{ rolls: { min, max }, entries: [{ itemId, weight, quantity }] }`), never able to come out empty. Default none. |
| `ore` | 0–1 | no | Share of rock that's ore, in small clumps. Default 0.04. |
| `loose` | 0–1 | no | Share of rock that's rubble or sand, which falls into open space below. Default 0. |
| `water` | 0–1 | no | Share of open floor tiles that hold a puddle. Default 0. |

Shares are about right, not exact: the noise spreads evenly over a big area,
not inside one chunk. `ore` and `loose` together can't be more than 1.

## Example

```ts
import type { CaveType } from "#geo/models";

export default {
    id: "the-depths",
    name: "The Depths",
    description: "Plain rock, water and rubble going down and down.",
    role: "Ores and general materials",
    exposure: "heat",
    bands: [
        {
            name: "Upper tunnels",
            fromDepth: 0,
            ore: 0.05,
            water: 0.1,
            deposits: [{ itemId: "coal", weight: 6, xp: 4, quantity: { min: 1, max: 3 } }],
            finds: [
                {
                    itemId: "uncut-geode",
                    chance: 0.03,
                    opens: [{ rolls: { min: 1, max: 2 }, entries: [{ itemId: "ruby", weight: 1, quantity: { min: 1, max: 1 } }] }],
                },
            ],
        },
        {
            name: "Warm galleries",
            fromDepth: 40,
            exposure: 1,
            deposits: [{ itemId: "iron-ore", weight: 5, xp: 6, quantity: { min: 1, max: 3 }, regrowHours: 48 }],
        },
    ],
    entrance: "depths-entrance",
    setPieces: [{ id: "flooded-chamber", weight: 2, fromDepth: 20 }],
} satisfies CaveType;
```
