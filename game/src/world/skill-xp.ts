import type { StatId, StatModifier } from "../engine/engine.types";
import { applyModifiers } from "../engine/stats";

/** The stat that raises every skill's XP. */
export const ALL_SKILL_XP_STAT: StatId = "allSkillXp";

/** The stat that raises one skill's XP: "fishing" → "fishingXp". */
export const skillXpStat = (skill: string): StatId => `${skill}Xp`;

/**
 * XP in a skill under these modifiers: the skill's own bonus and the one for
 * every skill add together. XP is whole, so a leftover fraction is the chance
 * of one more: +10% of 25 is 27, half the time 28. `roll` is 0 to just under 1.
 */
export function boostedXp(skill: string, amount: number, modifiers: readonly StatModifier[], roll: () => number): number {
    const stat = skillXpStat(skill);
    const own = modifiers.map((modifier) => (modifier.stat === ALL_SKILL_XP_STAT ? { ...modifier, stat } : modifier));
    // To a millionth, so 60 × 1.1 isn't a hair over 66.
    const exact = Math.round(applyModifiers(amount, own, stat) * 1e6) / 1e6;
    const whole = Math.floor(exact);
    const leftover = exact - whole;
    return Math.max(0, leftover > 0 && roll() < leftover ? whole + 1 : whole);
}
