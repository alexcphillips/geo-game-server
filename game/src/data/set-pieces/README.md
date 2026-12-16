# Set pieces

Hand-drawn pockets stamped into a cave's rock: an ore pocket in a rock
shell, a flooded chamber, a cave's entrance. A [cave](../caves/README.md)
names its `entrance` and lists the set pieces its chunks may hold. Each
chunk rolls whether it gets one (`setPieceChance` in
[config/mining.ts](../config/README.md#miningts)), picks one by weight among
those allowed that deep, and puts it anywhere inside the chunk, maybe flipped
left to right.

## The map

One character per tile. Every line must be the same width; indentation is
ignored.

| Character | Tile |
| --- | --- |
| `?` | Keep whatever the noise put there |
| `@` | Open space where the player starts, with a ladder to stand on (entrances only, on the top line) |
| `H` | Open space with a ladder in it, there from the start |
| `.` | Open space |
| `#` | Rock |
| `B` | Bedrock (never breaks) |
| `r` | Rubble |
| `s` | Sand |
| `~` | Water |
| `g` | Poison gas |
| `i` | Ice |
| `o` | Ore (what it holds is rolled from the band) |

- A piece must fit in one chunk (`chunkSize`, 32 now).
- Use `?` around the edges so the piece blends into the rock.
- Rubble and sand over open space fall once the cave starts moving, and
  water flows: that's how a loose ceiling or a flood is drawn.
- An entrance has exactly one `@`, on its top line. The cave puts it at the
  top with the `@` at x = 0; it's never flipped by the cave, whatever
  `mirror` says, and no other piece lands in a chunk it touches.

## Fields

Model: `SetPiece` in `#geo/models` (`content/models.ts`).

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `id` | text | yes | Must match the file name. |
| `name` | text | yes | For you; the app doesn't show it yet. |
| `map` | text | yes | The drawing (above). |
| `mirror` | yes/no | no (default yes) | Whether a cave may flip it left to right. |

## Example

```ts
import type { SetPiece } from "#geo/models";

export default {
    id: "ore-pocket",
    name: "Ore pocket",
    map: `
        ??DDD??
        ?DoooD?
        DoooooD
        ?DoooD?
        ??DDD??
    `,
} satisfies SetPiece;
```
