import { Match, searchDecide } from './learnedSearchEngine.mjs';
import { LEARNED_MATCH_RULESET, type LearnedSearchRequest } from './learnedSearchProtocol';

export const SEARCH_OPTIONS = { worlds: 64, minWorlds: 8, stages: [16], margin: 2, phases: ['work'], threads: 0 };

export function searchRuntime(searchSeed: number, position: number) {
    return { rng: (searchSeed ^ Math.imul(position + 1, 0x9e3779b1)) >>> 0, uid: 0 };
}

export function runLearnedSearch(request: LearnedSearchRequest, net: unknown) {
    const { position, seed, searchSeed, actions, expected } = request;
    if (actions.length !== position) return null;
    const match = new Match(seed, false, 'glory', 3, LEARNED_MATCH_RULESET);
    for (const { round, player, move, args } of actions) {
        if (round !== match.state.round || Number(player) !== match.actor || args.length > 1) return null;
        match.replayAcceptedMove(args.length === 0 ? [move] : [move, args[0]]);
    }
    if (match.state.phase !== 'work' || match.state.round !== expected.round || match.actor !== expected.actor ||
        match.runtime.rng !== expected.dealRuntime.rng || match.runtime.uid !== expected.dealRuntime.uid) return null;

    // This comparison is only a drift check. The policy and search use the engine's seat view.
    const { x, a } = match.observation();
    const moves = match.legal().map(candidate => candidate.move);
    if (JSON.stringify([x, a, moves]) !== JSON.stringify([expected.x, expected.a, expected.moves])) return null;
    return searchDecide(match, net, SEARCH_OPTIONS, searchRuntime(searchSeed, position));
}
