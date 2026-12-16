# Slayer

One file per line of quests ("Spiders"), each a list of tiers, easiest first.
A player pays `cost` coins to start a tier, kills its targets, and its boss
comes to them on the map. The boss follows them for 10 minutes
(`GEO_SLAYER_BOSS_MINUTES` in the shared contract), counted from when it first
appears there. Beating it pays Slayer XP; losing to it, or letting the time
run out, ends the quest. One quest at a time. Fleeing doesn't end it.

**The reward is the boss's chest.** The quest itself pays only XP: everything
worth having, rare rolls included, goes in the boss enemy's `chests`
(`data/enemies/`), so a boss must always give them (`chance: 1`).

While hunting, the targets spawn anywhere for that player, whatever their
habitat or tier (`questTargetWeight` in `config/spawns.ts`). Kills in a
dungeon count too.

Slayer opens with tier 2 enemies (Combat 5 and Trial I;
`GEO_SLAYER_UNLOCK_TIER` in the shared contract), so every boss should be
stronger than anything in tier 1.

## Fields

Model: `SlayerLine` in `#geo/models` (`content/models.ts`).

| Field | Type | What it does |
| --- | --- | --- |
| `id` | text | Must match the file name. |
| `name` | text | Shown on the Slayer page. |
| `tiers[].targets` | list of enemy ids | Killing any of these counts. They need a sprite, or they never spawn. |
| `tiers[].kills` | whole number | How many to kill before the boss comes. |
| `tiers[].boss` | enemy id | Needs `chests` with `chance: 1` and `leavesAfterWinning: true`. Leave it out of `config/spawns.ts` and give it no `habitats`. |
| `tiers[].cost` | whole number | Coins to start. |
| `tiers[].level` | whole number | Slayer level needed. A line's first tier should be 1. |
| `tiers[].xp` | whole number | Slayer XP for beating the boss. |
