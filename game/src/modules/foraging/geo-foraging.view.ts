import type { GeoForagingRunView, GeoItemAmount, GeoTreeView } from "@geo/shared";
import { CONTENT, FORAGING } from "../../content";
import { TREE_GROWTHS } from "../../content/foraging";
import { cantPlay, cardTargets, exposedLayer, isGlowing, likelyFinds, previewGrowths, visibleTraits, type ForagingState, type RolledTree, type TreeProgress } from "../../foraging/foraging-run";

/**
 * A foraging tree and Run as the app sees them. Hidden traits and the resin
 * left stay hidden until a Knock on Wood.
 */

export function toTreeView(tree: RolledTree, progress: TreeProgress): GeoTreeView {
    const def = CONTENT.trees[tree.speciesId];
    if (!def) throw new Error(`Unknown tree species "${tree.speciesId}"`);
    const moves = new Map(previewGrowths(tree, progress).map((move) => [move.id, move]));
    return {
        speciesId: def.id,
        name: def.name,
        description: def.description,
        art: def.art,
        traits: visibleTraits(tree, progress.inspected).map((id) => {
            const trait = FORAGING.traits[id];
            return { id, name: trait.name, description: trait.description, clue: trait.clue };
        }),
        growths: TREE_GROWTHS.filter((id) => progress.growths[id] !== undefined).map((id) => {
            const growth = FORAGING.growths[id];
            return { id, name: growth.name, description: growth.description, amount: progress.growths[id] ?? 0,
                max: growth.max,
                next: moves.get(id)?.text ?? "",
                idle: moves.get(id)?.idle ?? true,
                clock: moves.get(id)?.clock ?? null,
                open: id === "glowcap" && isGlowing(progress),
                covered: progress.ivyOn === id,
                honied: id === "bracket-fungus" && progress.honied,
            };
        }),
        integrity: progress.integrity,
        maxIntegrity: progress.maxIntegrity,
        layer: exposedLayer({ tree, integrity: progress.integrity, maxIntegrity: progress.maxIntegrity }),
        bark: progress.bark,
        canopy: progress.canopy,
        fruit: { itemId: def.canopy.itemId, name: CONTENT.items[def.canopy.itemId]?.name ?? def.canopy.itemId },
        ivyOn: progress.ivyOn,
        logs: progress.logs,
        rotted: progress.rotted,
        likely: likelyFinds(tree.speciesId).map((id) => FORAGING.growths[id].name),
    };
}

const amounts = (record: Record<string, number>): GeoItemAmount[] =>
    Object.entries(record)
        .filter(([, quantity]) => quantity > 0)
        .map(([itemId, quantity]) => ({ itemId, quantity }));

export function toForagingRunView(id: string, placeId: string, axe: { itemId: string; name: string }, state: ForagingState): GeoForagingRunView {
    return {
        id,
        placeId,
        tree: toTreeView(state.tree, state),
        fatigue: state.fatigue,
        maxFatigue: state.maxFatigue,
        turn: state.turn,
        notch: state.notch,
        resin: state.inspected ? state.resin : null,
        tapYield: state.tapYield,
        hollow: state.hollow,
        warnings: state.warnings.map((event) => ({ id: event, ...FORAGING.events[event] })),
        surgeTurns: state.surgeTurns,
        smoked: state.smoked,
        haul: amounts(state.haul),
        message: state.message,
        lastTurn: state.lastTurn,
        hand: state.hand.map((card) => ({ ...card, fatigue: CONTENT.foragingCards[card.cardId]?.fatigue ?? 0, blocked: cantPlay(state, card), targets: cardTargets(state, card) })),
        axe,
        outcome: state.result && { ...state.result },
    };
}
