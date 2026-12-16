import { GEO_SLAYER_QUEST_ID, type GeoQuestView, type GeoSlayerQuest, type GeoSlayerStage } from "@geo/shared";
import { CONTENT, type GameContent } from "../../content";
import type { SlayerTierDef } from "../../content/content.types";

/** A quest the player is on, as it's stored. */
export type SlayerState = {
    /** "<line>.<tier>", e.g. "spiders.1". */
    questId: string;
    kills: number;
    startedAt: number;
    tracked: boolean;
    /** The boss on the map, once it's there. */
    boss: { spawnId: string; leavesAt: number } | null;
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI"];

const questId = (lineId: string, index: number) => `${lineId}.${index + 1}`;

/** Every tier of every line, by quest id. */
export function slayerTiers(content: GameContent = CONTENT): Map<string, SlayerTierDef & { title: string }> {
    return new Map(
        Object.values(content.slayer).flatMap((line) =>
            line.tiers.map((tier, index) => [questId(line.id, index), { ...tier, title: `${line.name} ${ROMAN[index] ?? index + 1}` }] as const),
        ),
    );
}

const enemyName = (enemyId: string, content: GameContent) => content.enemies[enemyId]?.name ?? enemyId;

export function slayerQuestViews(content: GameContent = CONTENT): GeoSlayerQuest[] {
    return [...slayerTiers(content)].map(([id, tier]) => ({
        id,
        title: tier.title,
        targets: tier.targets.map((enemyId) => enemyName(enemyId, content)),
        kills: tier.kills,
        boss: { name: enemyName(tier.boss, content), sprite: content.enemies[tier.boss]?.sprite ?? tier.boss },
        cost: tier.cost,
        level: tier.level,
        xp: tier.xp,
    }));
}

/** Where a quest has got to. */
export function slayerStage(state: SlayerState, tier: SlayerTierDef, now: number): GeoSlayerStage {
    if (state.kills < tier.kills) return "hunting";
    if (!state.boss) return "summoned";
    return state.boss.leavesAt > now ? "boss" : "escaped";
}

/** The kills after a won fight against `enemyIds`; the same number if none were targets. */
export function killsAfter(state: SlayerState, tier: SlayerTierDef, enemyIds: readonly string[]): number {
    const counted = enemyIds.filter((id) => tier.targets.includes(id)).length;
    return Math.max(state.kills, Math.min(tier.kills, state.kills + counted));
}

/** The quest as the quest log shows it; null once the boss has got away. */
export function slayerQuestLogView(
    state: SlayerState,
    tier: SlayerTierDef & { title: string },
    now: number,
    content: GameContent = CONTENT,
): GeoQuestView | null {
    const stage = slayerStage(state, tier, now);
    if (stage === "escaped") return null;
    const hunting = stage === "hunting";
    return {
        id: GEO_SLAYER_QUEST_ID,
        title: `Slayer: ${tier.title}`,
        giver: null,
        status: "active",
        objectives: [
            hunting
                ? { id: "kill", label: `Kill ${tier.targets.map((id) => enemyName(id, content)).join(" or ")}`, current: state.kills, target: tier.kills }
                : { id: "boss", label: `Defeat the ${enemyName(tier.boss, content)}`, current: 0, target: 1 },
        ],
        tracked: state.tracked,
        startedAt: new Date(state.startedAt).toISOString(),
        unlocksTier: null,
        // The reward is the boss's chest.
        rewards: { coins: 0, items: [] },
    };
}
