# Config

Tuning numbers that aren't a list of things. Each file is required, and
there's no `id`. Hover a field in VS Code for what it does.

## player.ts

| Field | What it does |
| --- | --- |
| `baseStats` | A player's stats before gear and talismans: `maxHealth`, `attack`, `defense`, `speed`, `critChance`, `critMultiplier`. |

Skill levels (max 50, the XP curve, +1% damage per combat level) are in
`shared/src/skills.ts`, not here, because the app uses them too.

## starter-kit.ts

What a new account gets.

| Field | What it does |
| --- | --- |
| `items` | `{ itemId, quantity }` granted. Cards are `card.<id>`. |
| `loadouts` | `{ name, equip: { slot: itemId } }[]`, saved in the wardrobe in order; the first is worn. Each item must be in `items`. |
| `handSkills` | Every starter card of these skills becomes that skill's first hand. |
| `lunchbox` | Food packed into the lunchbox, slot by slot. |
| `bait` | Bait packed into the bait slots, slot by slot. |
| `supplies` | Cave supplies packed into the supply slots, slot by slot: no more than the starting slots, a stack each, each supply once. |

Changes apply to new accounts. To re-grant to everyone, run
`npm run wipe:geo -- --yes`.

## spawns.ts

Enemy spawns around each player.

| Field | What it does |
| --- | --- |
| `reachMetres` | How far away a fight can start. |
| `maxSpawnMetres` | New spawns land at most this far away. Keep it under `reachMetres` (by ~10 m) so GPS drift doesn't leave a fresh spawn out of reach. |
| `minSpawnMetres` | New spawns land at least this far away. |
| `outOfReachSeconds` | How long a spawn lingers once you walk out of reach. |
| `respawnAfterWinSeconds` | A beaten spawn holds its slot this long. |
| `countWeights` | Weights for having 1, 2, 3… spawns at once. The list's length is the cap. |
| `windowMinutes` | How long one roll of `countWeights` holds. |
| `spawnGapSeconds` | At most one new spawn this often. |
| `lifetimeMinutes` | `{ min, max }` a spawn lasts. |
| `tierUnlockLevels` | The combat level that opens each enemy tier: `[1, 5, 12…]` is tier 1 from level 1, tier 2 from 5, tier 3 from 12. Must start at 1 and go up. An enemy whose [`tier`](../enemies/README.md#fields) the player hasn't opened never spawns for them. A tier with a [Trial](../quests/README.md#trials) also needs it turned in. |
| `lowerTierWeights` | How common enemies of tiers below the player's are, against their own tier's (1): one tier below, two below… The last carries on for any lower. Above 0, so old materials still turn up. |
| `questTargetWeight` | How hard a quest pulls new spawns toward the enemies its kill objectives still need, against the anywhere pool's 1. They spawn anywhere, whatever their habitat or tier. |
| `enemies` | `{ enemyId, weight }`: which enemies spawn anywhere, how often. Enemies with no `habitats` spawn only from here. |
| `habitats` | Per kind of place (`water`, `mining`, `foraging`, `farming`, `landmark`): `{ influenceMetres, weight }`. Each new spawn picks where it's from by weight: `enemies` has 1, and each kind of place nearby has its `weight` when the player is on it, fading to nothing at `influenceMetres` (at most 250). Who lives there is each enemy's [`habitats`](../enemies/README.md#habitats). A place within reach gets its spawns beside it; farther, they land on the player's side facing it. Keep `water` within `maxSpawnMetres`, so water creatures land on the shore. |

## fishing.ts

| Field | What it does |
| --- | --- |
| `baseOdds` | `eelChance`, `baitSaveChance`, `seaCreatureChance` (0–1) before gear and mayor perks. |
| `rarityWeight` | How often each rarity bites, when the rod allows it. Any water can bite any rarity: the rod's `maxRarity` is the only cap. |
| `rarityDifficulty` | Quality thresholds × this: rarer fish need more Finesse. |
| `scentBoost` | Each point of bait Scent past 1 makes every bite rarer than common this much likelier. Worm bait (Scent 1) is the baseline. |
| `activityBoost` | Per spot activity (`calm`, `rippling`, `active`, `frenzied`, rolled per spot per hour by `geoFishingActivity` in shared): every bite rarer than common is this many times likelier, on top of Scent. It's why a lively spot is worth walking to. |
| `likedBait` | How many times likelier a fish is with a bait it goes for (its `baits`) on the hook. |
| `timesOfDay` | The hour each time of day starts, on the player's clock. Fish `times` use them. |
| `rarityPower` | Fishing Power each rarity shrugs off. Only power above it reels faster and tires the fish quicker, so a big rod outclasses small fish but rare ones still fight. |
| `parTurns` | Turns a clean fight should take, per rarity. Past par, nothing earns Finesse and each turn costs 1. |
| `sellValue` | NPC sell value of a regular fish, per rarity. Quality fish are Soulbound and never sell. |
| `fillet` | Regular fish a quality one is cut into, per tier: rolled from `min` to `max` for each fish. |
| `tuning.zoneLow`, `zoneHigh` | The sweet Tension zone, as a share of the line's cap. |
| `tuning.tierThresholds` | Finesse needed for bronze, silver, gold, ruby. |
| `tuning.maxTurns` | A fight this long is lost. |
| `seaCreatures` | The [enemies](../enemies/README.md) a sea creature can be: `{ enemyId, weight }`. Fighting one starts a combat Run. Empty: no sea creatures. |

## foraging.ts

Read by `foraging/foraging-run.ts`.

| Field | What it does |
| --- | --- |
| `fatigue` | Fatigue at the start of a tree Run. Cards spend it; Recover cards give some back. It's the only limit on a Run: there's no turn limit. |
| `notch` | `{ max, damage }`: most Notch a tree takes, and damage each adds to later chops. |
| `strippedBark` | `{ below, bonus }`: once fewer than `below` bark are left, every hit deals `bonus` more. |
| `tap` | `{ perTurn }`: resin a tapped tree gives each turn's end, plus the axe's tap bonus. |
| `sapSurge` | `{ turns, multiplier }`: how long a Sap Surge lasts and what it multiplies Tap by. |
| `rotten` | `{ damage, integrity, eventChance }`: multipliers on damage and Integrity, and its own event chance. |
| `ancient` | `{ integrity }`: multiplier on Integrity. |
| `sapRich` | `{ resin, tap }`: multiplier on the resin pool, and resin a turn instead of `tap.perTurn`. |
| `fungus` | `{ growth, coveredGrowth }`: Bracket Fungus size gained for the bark it eats each turn (on a Fungus-covered tree). |
| `canopyMax` | How many times its starting fruit the canopy can grow to. |
| `find` | `{ max, loud, animals, deeper }`: what a chop finds, one growth by weight. At most `max` growths on the tree; at `loud` noise or more animals weigh `animals` times as much and a woodpecker is scared off, at 0 noise none come; `deeper` (`{ sapwood, heartwood }`) is how much more a find starts with once the cut is that deep. |
| `hive` | `{ honey, fruit }`: what the bees make each turn. Full (`growths.beehive.max`), they swarm and the honey goes. |
| `grubs` | `{ growth, woodpeckerAfter }`: grubs gained each turn, and the turn a woodpecker comes for them. |
| `woodpecker` | `{ eats, drillTurns }`: grubs eaten a turn, and the turns of it before a hollow opens. It flies off when they run out. |
| `squirrelTurns` | Turns a squirrel stays before it runs off with its stash. |
| `heartRot` | `{ damage }`: added to every chop for each log Heart Rot has turned to punk wood (1 a turn, never the last). |
| `glowcap` | `{ every, open }`: it opens every `every` turns, for one, and gives `open` then (else 1). |
| `stash`, `honied` | `{ per, pools }`: a roll of `pools` for every `per` fruit raided from the squirrel, or honeyed fungus harvested. |
| `hollowLoot` | Pools rolled when a hollow is taken. |
| `items` | `{ resin, punkWood, burl }`: Tap's resin, a Rotten tree's heartwood, and what freeing the Burl gives (`{ itemId, quantity }`). |
| `layers` | `{ sapwood, heartwood }`: where each layer starts, as a share of Integrity left (e.g. 0.7 and 0.3). A species can set its own. |
| `savedTreeHours` | How long a rolled tree stays saved for a player at a place, unless harvested first. |
| `xp` | `{ itemId: xp }`: Foraging XP for each one a Run takes, felled or not; unlisted gives none. Felling adds the species' `xp`. Standing harvest is the skill and the fall finishes it, so logs give none and what takes play to get gives most. |
| `secondTraitChance` | Chance a tree rolls a second trait. |
| `eventChance` | Chance each turn that an event is telegraphed. |
| `traits` | Every trait (`rotten`, `hollow`, `burl`, `sap-rich`, `knotty`, `fungus-covered`, `ancient`): `name`, `description`, `visible` before the Run, the `clue` shown when visible, its roll `weight`, and `drops`: `{ itemId, chance }` it can give, each rolled on its own (any item, e.g. the Hollow's Owl Feather talisman). |
| `growths` | Every growth (`beehive`, `bracket-fungus`, `heart-rot`, `glowcap`, `grub-colony`, `woodpecker`, `squirrel`, `ivy`): `name`, `description`, the foraging material it gives (`itemId`; none for the woodpecker, or the squirrel, which gives the fruit it took), the `quantity` it turns up with (fungus: size; woodpecker: holes drilled; squirrel: fruit stashed), the `max` it can hold, `harvestFatigue`: extra Fatigue to harvest it (default 0; the Beehive's is waived while smoked), and its `weight` against the others. What each does on its turn is `growthTurn` in `foraging/foraging-run.ts`. |
| `events` | Every event (`sap-surge`, `exposed-hollow`), all opportunities, never losses: `name`, its `warning` a turn ahead, and `description`. |

## mining.ts

Tile materials, excavation methods and exposure kinds for cave Runs. The lists themselves are fixed in `content/mining.ts`; this names and tunes them. Chunk generation (`mining/cave-chunks.ts`) reads `generation`; the Run (`mining/cave-run.ts`, `mining/cave-physics.ts`, `mining/cave-knowledge.ts`) the rest.

| Field | What it does |
| --- | --- |
| `tiles` | Every tile material (`air`, `rock`, `bedrock`, `rubble`, `sand`, `water`, `gas`, `ice`, `ore`, `platform`): `name`; `solid` (blocks movement and light); `loose` (solid, and bare hands break it: rubble, sand); `unbreakable` (solid, never breaks: `bedrock`); and `physics`, how it moves in the tick after each card play: `still`, `falls` (into open space below), `flows` (down, flooding low spaces), `rises` or `sinks` (gases spreading). |
| `capabilities` | Every excavation method (`clear`, `pick`, `demolition`, `precision`, `resonant`): `name`, `description`, `breaks` (the toughest ore tier it takes; 0 = loose tiles only, every other method breaks any rock) and `spares` (leaves ore and formations in the footprint whole; default false). Every deposit's `tier` must be within some method's `breaks`. `pick` breaks up to the held [pickaxe](../pickaxes/README.md)'s tier instead, and its `breaks` is the highest tier a pickaxe may have, which can't be more than the strongest other method's. |
| `exposure` | Every exposure kind (`heat`, `cold`, `gas`): `name` and `description`. A cave type picks one; its bands set how fast it builds. |
| `generation` | How caves are built, chunk by chunk. `chunkSize`: tiles per chunk side (set pieces must fit in one). `caverns` and `tunnels`: `{ scale, share }`, how big their shapes are in tiles and the share (0–1) of tiles each opens. `caverns` also has `clearRadius`, tiles around the entrance with none, and `fadeTiles`, how far past that they take to reach their full share. `patches`: how big the clumps of `ore`, `loose` rock and `water` are, in tiles. `setPieceChance`: chance each chunk holds one of its cave's [set pieces](../set-pieces/README.md). What the rock is made of is set per band in [caves](../caves/README.md). |
| `run` | How a cave Run moves. `startLight`: lamp light a Run starts with, plus the player's `lampLight` stat. `light`: per tile moved, `walk` (across, down, swimming), `climb` (up, gripping the rock), `fixture` (up or down a rope or ladder). `fall`: past `safeTiles`, each tile fallen costs `damagePerTile` HP; water breaks a fall. `pathSearchTiles`: the most tiles one move's pathfinding looks at. `walkUp`: a card aimed out of reach walks the player over first, staying within `tiles` of where they stood, over explored tiles only. `view`: tiles sent around the player, `width` × `height`, both odd; only the ones the player knows. `lamp`: lights the open space joined to the player within `radius` tiles and the rock facing it, which become known for good; ore buried within the radius shows as a glint. `torch`: a torch lights the same way, `radius` tiles round it, when it's set; with the lamp out its light is walked at no HP. `physics`: the tick after each card play looks only at tiles next to a change, within `reach` tiles of the player, carrying at most `maxUnsettled` to the next tick; a falling tile landing on the player costs `hit` HP. `exposure`: builds to `max`, where every play costs `hpAtMax` HP; each play adds the band's `exposure` plus `inGas` while standing in gas, and a play that adds none takes `recover` off. `dark`: out of light, the player can still move over tiles they know, at `hpPerTile` HP a tile (none in a torch's light). `pack`: the haul and unopened finds weigh up to `capacity` plus the player's `packCapacity` stat (each material's `weight`); with no room for an ore's deposit, digging leaves that ore in the rock. `regrowHours`: how long a taken deposit takes to refill its tile, unless its band entry says. |

## farming.ts

| Field | What it does |
| --- | --- |
| `turnHours` | The farm takes a turn on its own this often: crops grow, weather lands, pests move, and the farming hand is ready again (each card plays once a cycle, 5 plays in all). |
| `maxTurnsAway` | Turns the farm takes while the player is away; past this it waits for them (nothing grows, nothing is lost). |
| `startSize` | The odd-sized square a new farm owns in the middle of the 9×9. |
| `unlockCost` | `{ first, step, compost, compostFrom, itemId }`: coins for the nth extra tile are first + step × (n − 1); from the `compostFrom`th bought on (counting from 0), each also takes `compost` of `itemId`, which Compost Bins make. |
| `rotChances` | Harvest or push: rot chance on each turn a ripe crop waits. Each wait it survives adds +1 yield; the list's length caps that. |
| `pests` | `fromTurn`: no pests before this turn. Then each turn one spawns with chance `chancePerCrop` × liked crops growing, at most `maxChance`, while fewer than `max` are on the farm. |
| `events` | `fromTurn`: no farm events before this turn. Then each turn telegraphs one for the next with this `chance` (which one: their `weight`s in `farm-events/`). |
| `orders` | The weekly Order Board: `perWeek` orders for plain crops, each asking for `value` (`{ min, max }`) coins of NPC sell value. Completing pays that × `rewardMultiplier` plus the deposit back; accepting costs `depositShare` of the reward, lost if the week ends first. |
| `contests` | Weekly farm contests (Total Harvest, Top Mutation, a rotating crop). `prizes`: coins for 1st, 2nd, 3rd…; `participation`: for every other entrant. Paid each Monday 00:00 UTC. |
| `pesthunter` | The Pesthunter button on the farm. A caged pest turned in pays its `bounty` (in the pest's file) in points, and no drops. `shop`: `{ itemId, price }` items those points buy. |
| `globalEvents` | Server-wide events: one `{ eventId, days, weight }` picked each week by `weight`, announced Monday, running the week's last `days` days (UTC). Every farm's turns during it get the event. |
| `waste` | Nuclear waste from a Reactor. Each turn a waste tile spreads to one beside it with `spreadChance` (killing what grows there); empty tiles next to waste get mutation chances × `mutationBoost`; each waste tile has `pestChance` of a `pest` crawling out. The Hazmat Scrub card clears one. |
| `shrine` | The Mysterious Shrine. An offering worth `value` coins (NPC sell value) grants a blessing with chance value ÷ (value + `halfValue`), so more is better but never certain. A failed roll is a curse `curseShare` of the time. `blessings`: `{ id, name, description, turns, weight, curse }`; ids are `growth`, `plenty`, `mutation` and (a curse) `pests`. |
| `pollinateBoost` | Hand Pollinate multiplies a tile's mutation chances by this on the next turn. |
| `mutationRamp` | Added to a mutation's chance on a tile for each cycle in a row its recipe held there without sprouting (0.25: a 25% recipe is certain by its fourth cycle). A cycle it doesn't hold starts it over. |
| `weatherWeights` | How often each weather is rolled for a farm turn (seeded per farm): `clear`, `rain`, `heatwave`, `frost`. |

## elections.ts

| Field | What it does |
| --- | --- |
| `firstMayor` | In office before any election has finished. |
| `candidates` | Mayors standing in each election. |
| `minHours` | An election ends at the first Monday 00:00 UTC at least this far away. |

## curation.ts

The museum, kept by the Curator (a vendor with `museum: true`). Only gear goes on display: weapons, armor, tools, rings and amulets. Never materials, talismans, pets, food or fish (the fish log is the Angler's). A piece on display can be taken back, and stays logged.

| Field | What it does |
| --- | --- |
| `xp` | Curation XP the first time each item is logged, by its rarity. |
| `milestones` | `{ logged, offers }`: reaching `logged` pieces gives a chest selection, rolled like an enemy's `chests.offers` (at least one at chance 1). Lowest first. |

## economy.ts

| Field | What it does |
| --- | --- |
| `placeholderSellValue` | NPC sell value, per rarity, for items without their own `sellValue`. |

## weapons.ts

| Field | What it does |
| --- | --- |
| `types` | Weapon types (`dagger`, `sword`…). A weapon's `weapon.type` and a card's `requiresWeapon` must use these. Add a type here first. |
| `styles` | How weapons fight (`melee`…). Same rules. |
| `offHandTypes` | Off-hand types (`shield`…). Off-hand armor's `offHand.type` and a card's `requiresOffHand` must use these. |
| `unarmed` | `{ type, style, modifiers }`: what the player fights with when no weapon is equipped (fists, +1 attack). Its type and style must be in the lists above. |

## chest-tiers.ts

| Field | What it does |
| --- | --- |
| `tiers` | `{ id, name, cost }` for `plain`, `gold`, `ruby`, `void`: shown name and coins to open (0 = free). The four ids are fixed in code. |

## pets.ts

Pets, after Hypixel SkyBlock's (see [pets](../pets/README.md)).

| Field | What it does |
| --- | --- |
| `maxLevel` | Pets stop levelling here. |
| `xpCurve` | `{ base, rarityMultiplier }`: XP from level L to L + 1 is base × L × the rarity's multiplier. |
| `otherSkillShare` | Share of other skills' XP the active pet gains (Hypixel: a third). |
| `skillMultiplier` | Extra pet XP from a skill, e.g. `{ fishing: 1.5 }`. |
| `upgrades` | Kat's price to raise a pet from each rarity, `{ coins, items?, hours }`, for pets without their own. |
| `upgradeDiscountPerLevel` | Taken off Kat's coins and hours per pet level. |
| `heldItemRemovalCost` | Coins to take a held item off a pet, by the held item's rarity. |

## wardrobe.ts

Saved loadouts of gear and a pet (see `modules/wardrobe`).

| Field | What it does |
| --- | --- |
| `startingSlots` | Loadout slots every player has. |
| `maxSlots` | The most slots that can be bought up to. |
| `slotCost` | `{ first, step }`: coins for the first slot bought, then `step` more for each after. |
| `autoSwapCost` | Coins to unlock auto-swap, once: the loadout tagged for combat or fishing is worn as that starts. |

## rift.ts

The daily rift (see the game README's "The daily rift").

| Field | What it does |
| --- | --- |
| `walkMetres` | Walking each UTC day that unlocks that day's rift. |
| `openHours` | How long an opened rift spot lasts. A Run started there may finish after it closes. |
| `nearMetres` | A rift opens only this close to where the server last saw the player. Keep it well over GPS drift. |
