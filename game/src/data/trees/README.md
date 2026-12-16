# Trees

Tree species for foraging Runs. A Run is one tree: chopping lowers its
Integrity, and at 0 it falls and gives its logs. Bark, branches, the canopy,
resin and the inner layers can only be taken while it stands. Each tree
also rolls traits (`config/foraging.ts`), and chopping it finds growths, each
on a clock; the species only sets the odds. Everything a tree gives is an ordinary `foraging` material with
its own file in `materials/foraging/`.

## Fields

Model: `TreeSpecies` in `#geo/models` (`content/models.ts`).

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `id`, `name`, `description` | text | yes | As for any entry. |
| `role` | text | yes | What it's best for, shown in the Run menu. |
| `weight` | number > 0 | yes | How often it's the tree at a foraging place, against the other species. |
| `integrity` | whole number ≥ 1 | yes | How much chopping it takes to fall. |
| `layers` | `{ sapwood, heartwood }`, 0–1 | no | Where each layer starts, as a share of Integrity left. Default `config/foraging.ts` `layers`. |
| `logs` | `{ itemId, quantity }` | yes | What the fall gives. |
| `bark`, `branches`, `canopy` | `{ itemId, quantity }` | yes | Each part's item and how much the tree has. |
| `resin` | whole number ≥ 0 | yes | The resin pool Tap draws from. |
| `sapwood`, `heartwood` | item id | yes | What a cut into each inner layer gives. |
| `traitWeights` | `{ trait: weight }` | no | Trait odds on this species. Unlisted = the trait's weight in config. |
| `growthWeights` | `{ growth: weight }` | no | Growth odds on this species. Unlisted = the growth's weight in config; 0 = never. |
| `xp` | whole number ≥ 0 | yes | Foraging XP for felling one, on top of the XP for what the Run took (`config/foraging.ts` `xp`). |
| `art` | `{ shape, trunk, mark, leaf, fruit }` | yes | How it's drawn until painted art exists: `round` or `cone`, and colours like `#6b4a33`. |

The load checks every item is a foraging material, and that `heartwood`
starts below `sapwood`.
