# Cards

One file is one card: its rules, and the item players own and trade. The
item's id is `card.<id>`, so `fireball.ts` makes the item `card.fireball`.
Sort them into a folder per skill: `cards/combat/`, `cards/fishing/`…

Cards are a fixed hand: players pick up to 5 per skill (`GEO_HAND_SIZE`)
before a Run. There's no draw. Each copy has its own charges, spent only when
played; at 0 the card fades.

## Fields

Model: `Card` in `#geo/models` (`content/models.ts`). Hover any field in the editor for the same help.

Plus the [fields every item has](../README.md#fields-every-item-has).

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `skill` | text | yes | Which hand it goes in: `combat`, `fishing`, `mining`, `farming`, `foraging`. |
| `maxCharges` | whole number ≥ 1 | yes | Plays before it fades. |
| `cooldown` | whole number ≥ 1 | no | Combat: after it's played, it can't be played again for this many of your turns (skipped ones count). Omit for a card playable every turn. Shown as a Cooldown row. |
| `targets` | `enemy` / `self` | yes | Who the player aims it at. |
| `actions` | list of [actions](../EFFECTS.md#actions) | no (default none) | What playing it does, in order. |
| `effects` | list of [effects](../EFFECTS.md#effects-when-x-if-y-maybe-do-z) | no | Card-only rules, heard only when this card is played (e.g. free against Burning). |
| `tags` | list of text | no | e.g. `fire`, for `cardHasTag` conditions on gear and statuses. |
| `requiresWeapon` | list of weapon types/styles | no | The wielded weapon must carry one of these, e.g. `["dagger"]` or `["melee"]`. Listed in `config/weapons.ts`. Omit = playable with anything. |
| `requiresOffHand` | list of off-hand types | no | The off-hand must be one of these, e.g. `["shield"]`. Listed in `config/weapons.ts` (`offHandTypes`). With `requiresWeapon` too, both must hold. Omit = no off-hand needed. |
| `playableIf` | list of [conditions](../EFFECTS.md#conditions) | no | All must hold to play it; the app greys it out otherwise. `self` is you, `other` the target. e.g. `[{ type: "lacksStatus", who: "self", status: "venom-coat" }]` stops a self-buff being recast while it lasts, and frees it again if an enemy strips it. |
| `finesse` | `raises` / `lowers` | no | Fishing cards only: shown on the card. |

Weapon-exclusive cards: list the card in the weapon's `unlocksCards`
(see [weapons](../weapons/README.md)).

## Example: a combat card

```ts
import type { Card } from "#geo/models";

export default {
    id: "searing-cut",
    name: "Searing Cut",
    rarity: "uncommon",
    icon: "flaming-sword",
    description: "A blade heated until it glows. The wound keeps burning.",
    stats: [{ label: "Damage", value: "90% of Attack" }, { label: "Applies", value: "Burning" }],
    skill: "combat",
    maxCharges: 40,
    targets: "enemy",
    tags: ["fire"],
    requiresWeapon: ["sword"],
    actions: [
        {
            type: "attack",
            to: "other",
            amount: { stat: "attack", multiplier: 0.9 },
            element: "fire",
            delivery: "melee",
        },
        { type: "applyStatus", to: "other", status: "burning" },
    ],
} satisfies Card;
```

Combat cards differ by more than damage: a strong card gets a `cooldown`,
so it has to be timed rather than played every turn. Don't make a card whose
only job is to block: it costs a turn against every move but a telegraphed
big hit.

## Fishing cards

A fishing card's rules are code (`fishing/fishing-run.ts`), not `actions`.
A file in `cards/fishing/` sets
its name, charges, rarity and text. Its id must be one the code knows
(`fish.reel`, `fish.gaff`…). A new fishing card needs code. Describe it in
`stats` (Role / Does), as the existing ones do.

## Foraging cards

Every foraging card has a `forage` block: its `family` (`chop`, `notch`,
`strip`, `tap`, `inspect`, `recover`, `tend`), the `fatigue` it costs (negative
gives Fatigue back, up to the start amount), the `axeTag` it needs (`chop`,
`heavy`, `notch`, `strip`, `careful`, `tap`; omit for any axe), `oncePerRun`,
`wildlife` (aimed at a growth or the hollow: every card with a `harvest`, `smoke`, `honey`, `wrap` or `rattle` step, and only those), `noise` and `steps`. Ids start
`forage.`. The rules that read it are `foraging/foraging-run.ts`; a new card
needs no code unless it needs a new step.

The axe's bonuses come from the tag: chop damage for `chop`, `heavy` and
`notch` cards, strip yield for `strip` cards, tap yield for `tap` cards.

Every card with a `damage` step stirs something up on the tree. `noise` is
how loud it is: 0 finds no animals, and config `find.loud` or more finds
mostly animals and scares off a woodpecker. Only Chop-family cards make noise; they default to 1, the rest to 0.

`steps` is what it does, in order:

| Step | Fields | What it does |
| --- | --- | --- |
| `damage` | `amount`, `hits` (1), `perNotch` (config `notch.damage`), `spendNotch`, `knotty` (1), `fortunePerNotch` | Integrity damage per hit: amount + the axe's chop bonus + perNotch × Notch, + config `strippedBark.bonus` once bark is under `strippedBark.below`; × `knotty` on a Knotty tree; × config `rotten.damage` on a Rotten one. `spendNotch` empties Notch after; if the card fells the tree, the fall gets `fortunePerNotch` × the Notch spent as bonus Foraging Fortune. |
| `notch` | `amount` | Adds Notch, up to config `notch.max`. |
| `take` | `part`, `amount`, `knotty` (1) | Takes `amount` (× `knotty` on a Knotty tree) of `bark`, the `canopy`, or the exposed `layer`: bark, sapwood, or heartwood (config `items.punkWood` on a Rotten tree). Refused with no bark left, or while Ivy covers the canopy. |
| `freeBurl` | | Once, on a Burl tree, with the cut past the bark: config `items.burl`. |
| `tap` | | Resin every turn's end from the tree's pool until it runs dry. Once per tree. |
| `smoke` | `turns` | Calms the bees for `turns` turns after this one: they don't swarm, and harvesting the hive costs no extra Fatigue. Needs a hive and `wildlife: true`. |
| `harvest` | `share` (1) | The growth the player aims at, or that much of it (0–1), or the open hollow (config `hollowLoot`, and its trait `drops`), plus the growth's `harvestFatigue` (config). Needs `wildlife: true`. |
| `honey` | `cost` | Slathers that much honey on the fungus: from the beehive on the tree if it holds enough (it stays, and fills again), else from this Run's haul. Harvesting it also rolls config `honied`. |
| `wrap` | | Moves the ivy over the canopy, bark, fungus or grubs, as aimed. Nothing on the tree touches what it covers, nor can the player. |
| `rattle` | `grubs` | Adds grubs, starting a colony if there's none. |
| `watch` | `turns` | Everything living on the tree takes that many extra turns. |
| `inspect` | | Shows hidden traits and the resin left. |

```ts
import type { Card } from "#geo/models";

export default {
    id: "forage.undercut",
    name: "Undercut",
    rarity: "common",
    icon: "axe-in-stump",
    description: "Cut the notch first.",
    stats: [{ label: "Does", value: "Deal 6 Integrity damage and add 1 Notch (max 4). Later chops deal +3 per Notch." }],
    skill: "foraging",
    maxCharges: 40,
    targets: "self",
    forage: { family: "notch", fatigue: 1, axeTag: "notch", steps: [{ act: "damage", amount: 6, perNotch: 0 }, { act: "notch", amount: 1 }] },
} satisfies Card;
```


## Mining cards

Every mining card has a `mine` block: how it plays in a cave Run. One play
is one turn. Cards act on a footprint of tiles, not on single tiles. The
rules are `mining/cave-run.ts`; after each play the cave's physics ticks
(rubble and sand fall, water and gas move) and so does exposure.
A new card needs no code unless it needs a new field.

The player only sees what their lamp (`config/mining.ts` `run.lamp`) has lit
and what cards have revealed; ore buried in rock near the lamp shows as a
glint. What an ore tile holds is fixed by the cave's seed, so a reveal can
name it; how much it gives is rolled when it's mined.

| Field | Type | Required? | What it does |
| --- | --- | --- | --- |
| `category` | `info` `traversal` `resource` `hazard` | yes | Its main job, for sorting. |
| `light` | whole number ≥ 0 | yes | Lamp light it burns to play. |
| `footprint` | see below | yes | The tiles it acts on. |
| `dig` | `clear` `pick` `demolition` `precision` `resonant` | no | Breaks the footprint's tiles with this capability (`config/mining.ts`). `pick` breaks up to the held [pickaxe](../pickaxes/README.md)'s tier, and can't be played without one. |
| `uses` | `fuel` `charge` | no | Uses up one packed [supply](../supplies/README.md) of this kind. With `charge`, the charge's capability does the digging, so leave out `dig`. Fuel refills the lamp, up to full. (Ropes, ladders, rails and lifts are laid with the Build action, not a card.) |
| `reveal` | `{ what: "all" }` `{ what: "open" }` `{ what: "vein", tiles }` | no | Shows the player tiles in its footprint, through rock, for good. `all`: every tile, and what any ore holds. `open`: open space only (caverns, tunnels, water, gas). `vein`: aimed at ore the player can see or a glint, the ore joined to it (across or down) up to `tiles`, and what it holds; needs a `tile` footprint. |
| `only` | `"ore"` | no | Digs only the ore in its footprint. The rock around it is left whole and doesn't stop it. Needs a dig. |
| `fortune` | whole number ≥ 1 | no | Mining Fortune added for the ore this play mines, on top of the player's. Needs a dig. |
| `leaves` | `"rubble"` | no | What it breaks becomes rubble, not open space, and falls in the physics tick (it can land on the player). Ore and loose tiles in the footprint are left. Needs a dig; not with `only`. |
| `ease` | whole number ≥ 1 | no | Exposure taken off after the play's own exposure tick, down to none. |

A card must do something: a dig, `uses`, `reveal` or `ease`. One that digs
or reveals needs a footprint other than `self`. One that digs is refused
when nothing in its footprint would break. The player's own tile is never in a
footprint.

| Footprint | Fields | Tiles |
| --- | --- | --- |
| `{ shape: "self" }` | | None: no target. |
| `{ shape: "tile", range }` | | One tile within `range`. |
| `{ shape: "tunnel", length, width }` | | `length` tiles straight out from the player toward the tile picked (in the same row or column), `width` wide; a second row goes up, a second column left. |
| `{ shape: "radius", radius, range }` | | Every tile within `radius` of a centre picked within `range` (`range: 0` = around the player). |
| `{ shape: "column", length, range }` | | `length` tiles straight down from a tile picked within `range`. |

A card aimed at a tile it can't reach walks the player over first, if
there's a short, safe way over explored tiles; otherwise it's refused.

Ranges count tiles across or down, whichever is more (a diagonal step is
one).

```ts
import type { Card } from "#geo/models";

export default {
    id: "breach",
    name: "Breach",
    rarity: "uncommon",
    icon: "dynamite",
    description: "Set a charge and stand back.",
    stats: [{ label: "Does", value: "Blow a radius of 2 with a packed charge. The charge decides what breaks." }],
    skill: "mining",
    maxCharges: 30,
    targets: "self",
    mine: { category: "traversal", light: 3, footprint: { shape: "radius", radius: 2, range: 4 }, uses: "charge" },
} satisfies Card;
```

## Farming cards

Like fishing, a farming card's rules are code (`farming/farm.ts`), and its
shape (`tile`, `row`, `square3`, `ring`, `cross`, `none`) is in
`content/farming.ts` (`FARMING_CARDS`). A file in `cards/farming/` sets its
name, charges, rarity and text, and its id must be one the code knows
(`farm.swat`…). A new farming card needs code.

Farming cards cost no Labor. Each plays once a farm cycle, and a cycle
allows 5 plays in all (the hand's size), tracked on the farm: moving a
played card out of the hand and back, or swapping others in, gives no
extra plays.

## How players get cards

From a vendor (`vendors/`, selling `card.<id>`), a recipe (`recipes/`,
outputting `card.<id>`), enemy loot or chests, or the starter kit.
