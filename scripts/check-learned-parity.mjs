import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { alignModernismPayment, stagePinnedSearch } from './import-learned-search.mjs';

// Compile both implementations into temporary files outside either checkout.
const research = path.resolve(process.argv[2] ?? '../glory-rl');
const temp = await mkdtemp(path.join(tmpdir(), 'ne-learned-parity-'));
async function bundle(name, modules) {
    const outfile = path.join(temp, name + '.cjs');
    await build({
        stdin: {
            contents: modules.map(file => `export * from ${JSON.stringify(file)};`).join('\n'),
            resolveDir: process.cwd(),
        },
        bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'error',
        nodePaths: [path.resolve('node_modules')],
        define: { __PROF__: 'false' },
    });
    return (await import(pathToFileURL(outfile).href)).default;
}

try {
    const pinned = path.join(temp, 'pinned');
    await stagePinnedSearch(pinned, research, process.cwd());
    const referenceFiles = ['environment.ts', 'policy.ts', 'search.ts'].map(file => path.join(pinned, file));
    const upstream = await bundle('upstream', referenceFiles);
    await alignModernismPayment(pinned);
    const reference = await bundle('reference', referenceFiles);
    const web = await bundle('web', ['./src/learnedMatch.ts', './src/learnedObservation.ts', './src/learnedPolicy.ts']);
    const browser = await bundle('browser', ['./src/runLearnedSearch.ts', './src/learnedSearchEngine.mjs']);
    const spec = JSON.parse(await readFile(new URL('../public/ai/glory-r3-v3.json', import.meta.url), 'utf8'));
    const referenceNet = reference.loadNet(spec);
    const webNet = web.loadNet(spec);
    const searchNet = browser.loadNet(spec);
    const searchSeed = 549103;
    let checked = 0;
    let checkedAfterReshuffle = false;
    const phases = new Set();

    function request(G, actor, currentPlayer) {
        const { x, a, candidates } = web.learnedFrame(G, actor, currentPlayer);
        const { seed, actions } = G.learnedMatch;
        return { seed, searchSeed, position: actions.length, actions,
            expected: { actor, round: G.round, dealRuntime: G.dealRuntime, x, a, moves: candidates.map(({ move }) => move) } };
    }

    // Undo a payment selection and cancel a real Web construction. The board returns to the
    // original decision, so the pinned engine can search that same position without replay support.
    {
        const seed = 7;
        const match = new reference.Match(seed, true, 'glory', 3, 'r3');
        const game = web.createLearnedGame(seed, 'argmax', searchSeed);
        const ctx = { numPlayers: 4, currentPlayer: String(match.actor), playOrderPos: match.actor };
        const G = game.setup({ ctx });
        const execute = (move, ...args) => assert.notEqual(typeof game.moves[move]({ G, ctx, events: {}, playerID: ctx.currentPlayer }, ...args), 'string', move);
        const carpenter = G.publicWorkplaces.find(workplace => workplace.specialEffect === 'build');
        execute('placeWorker', carpenter.id);
        const [, card] = web.learnedFrame(G, match.actor, ctx.currentPlayer).candidates[0].move;
        execute('selectBuildCard', card);
        assert.equal(G.phase, 'discard');
        const [, payment] = web.learnedFrame(G, match.actor, ctx.currentPlayer).candidates[0].move;
        execute('toggleDiscard', payment);
        execute('toggleDiscard', payment);
        execute('cancelAction');
        assert.equal(G.phase, 'work');
        const job = request(G, match.actor, ctx.currentPlayer);
        const expected = reference.searchDecide(match, referenceNet, browser.SEARCH_OPTIONS, browser.searchRuntime(searchSeed, job.position));
        assert.equal(expected.searched, true);
        assert.deepEqual(browser.runLearnedSearch(job, searchNet), expected, 'human undo/cancel search parity');
        assert.equal(browser.runLearnedSearch({ ...job, expected: { ...job.expected,
            dealRuntime: { ...job.expected.dealRuntime, uid: job.expected.dealRuntime.uid + 1 } } }, searchNet), null, 'drift rejects search');

        const altered = new browser.Match(seed, false, 'glory', 3, 'r3');
        altered.state.deck.reverse();
        altered.runtime.rng ^= 0xff15aa;
        const hiddenSeats = [0, 1, 2, 3].filter(seat => seat !== match.actor);
        const first = altered.state.players[hiddenSeats[0]];
        const second = altered.state.players[hiddenSeats[1]];
        [first.hand, second.hand] = [second.hand, first.hand];
        assert.deepEqual(browser.searchDecide(altered, searchNet, browser.SEARCH_OPTIONS, browser.searchRuntime(searchSeed, job.position)),
            expected, 'search independent of actual hidden hand, deck order and RNG');
        console.log(`Search after human undo/cancel: matching move and gains (${expected.rollouts} rollouts).`);
    }

    // The original research engine matches payment rules by card name. Web intentionally
    // differs only when a card named モダニズム建設 is being built with an ordinary action.
    for (const action of ['build', 'gl_modernism_construction']) {
        const match = new upstream.Match(7, true, 'glory', 3, 'r3');
        const actor = match.actor;
        const ctx = { numPlayers: 4, currentPlayer: String(actor) };
        const G = web.createLearnedGame(7, 'argmax').setup({ ctx });
        for (const state of [match.state, G]) {
            state.phase = 'discard';
            state.buildState = { action, costReduction: 0, drawAfterBuild: 0 };
            state.players[actor].hand = ['gl_modernism_construction', '__consumable__', '__consumable__', 'gl_studio', 'gl_studio']
                .map((defId, i) => ({ uid: `payment-${i}`, defId }));
            state.discardState = {
                count: 4, reason: 'モダニズム建設の建設コスト（4枚）', selectedIndices: [1, 2],
                callbackAction: 'build_cost', callbackData: { buildCardUid: 'payment-0', drawAfterBuild: 0 },
                excludeCardUid: 'payment-0',
            };
        }
        const actual = web.learnedFrame(G, actor, ctx.currentPlayer);
        assert.deepEqual(actual.x, match.observation().x, action);
        assert.deepEqual(match.legal().map(({ move }) => move), [['confirmDiscard']], action);
        assert.deepEqual(actual.candidates.map(({ move }) => move), action === 'build'
            ? [['toggleDiscard', 3], ['toggleDiscard', 4]] : [['confirmDiscard']], action);

        const replay = new browser.Match(7, false, 'glory', 3, 'r3');
        Object.assign(replay.state, structuredClone(match.state));
        if (action === 'build') assert.throws(() => replay.replayAcceptedMove(['confirmDiscard']), /probe and commit disagreed/);
        else assert.doesNotThrow(() => replay.replayAcceptedMove(['confirmDiscard']));
    }
    console.log('Modernism payment: same observation, ordinary build rejects the premature confirmation on Web.');

    for (const seed of [7, 31, 71, 193, 1201, 20261209, 5300011, 5400017]) {
        const match = new reference.Match(seed, true, 'glory', 3, 'r3');
        const game = web.createLearnedGame(seed, 'argmax');
        const ctx = { numPlayers: 4, currentPlayer: '0', playOrderPos: 0 };
        const G = game.setup({ ctx });
        const initialDealRng = G.dealRuntime.rng;
        ctx.currentPlayer = String(G.startPlayer);
        const events = { endTurn({ next } = {}) {
            ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
            ctx.playOrderPos = Number(ctx.currentPlayer);
        } };
        const testedPrivacy = new Set();
        const searchedRounds = new Set();
        let steps = 0;
        while (!match.done) {
            const actor = match.actor;
            const at = `seed=${seed} step=${steps} round=${G.round} phase=${G.phase} seat=${actor}`;
            assert.equal(Number(G.paydayState?.currentPlayerIndex ?? G.cleanupState?.currentPlayerIndex ?? ctx.currentPlayer), actor, at);
            const expected = match.observation();
            const actual = web.learnedFrame(G, actor, ctx.currentPlayer);
            assert.deepEqual(actual.x, expected.x, 'observation: ' + at);
            assert.deepEqual(actual.a, expected.a, 'features: ' + at);
            assert.deepEqual(actual.candidates.map(candidate => candidate.move), match.legal().map(candidate => candidate.move), 'moves: ' + at);
            if (seed === 71 && [3, 8].includes(G.round) && G.phase === 'work' && actual.a.length > 1 && !searchedRounds.has(G.round)) {
                const job = request(G, actor, ctx.currentPlayer);
                const expectedSearch = reference.searchDecide(match, referenceNet, browser.SEARCH_OPTIONS, browser.searchRuntime(searchSeed, steps));
                assert.deepEqual(browser.runLearnedSearch(job, searchNet), expectedSearch, 'search move and gains: ' + at);
                searchedRounds.add(G.round);
                console.log(`Search round ${G.round}: matching move and gains (${expectedSearch.rollouts} rollouts).`);
            }
            if (!checkedAfterReshuffle && G.dealRuntime.rng !== initialDealRng && G.phase === 'work' && actual.a.length > 1) {
                const job = request(G, actor, ctx.currentPlayer);
                const expectedSearch = reference.searchDecide(match, referenceNet, browser.SEARCH_OPTIONS, browser.searchRuntime(searchSeed, steps));
                assert.equal(expectedSearch.searched, true, 'search must run after reshuffle: ' + at);
                assert.deepEqual(browser.runLearnedSearch(job, searchNet), expectedSearch, 'search after reshuffle: ' + at);
                checkedAfterReshuffle = true;
                console.log(`Search after reshuffle (${at}): matching move and gains.`);
            }
            for (const sampling of [false, true]) {
                const expectedRng = sampling ? reference.samplerRng(seed, steps) : null;
                const actualRng = sampling ? web.samplerRng(seed, steps) : null;
                const expectedDecision = reference.decide(referenceNet, expected.x, expected.a, expectedRng);
                assert.deepEqual(web.decide(webNet, actual.x, actual.a, actualRng), expectedDecision, 'inference: ' + at);
                G.learnedMatch.selection = sampling ? 'sample' : 'argmax';
                const [moveName, arg] = match.legal()[expectedDecision.index].move;
                assert.deepEqual(web.chooseLearnedMove(webNet, G, String(actor), ctx.currentPlayer),
                    { moveName, args: arg === undefined ? [] : [arg] }, 'web decision: ' + at);
            }
            if (!testedPrivacy.has(G.phase)) {
                const unseen = structuredClone(G);
                unseen.deck.reverse();
                unseen.dealRuntime.rng ^= 0xff15aa;
                unseen.log = [{ round: G.round, text: 'private diagnostic marker' }];
                for (const [seat, player] of Object.entries(unseen.players)) {
                    if (Number(seat) !== actor) player.hand.forEach(card => {
                        card.defId = card.defId === 'gl_village' ? '__consumable__' : 'gl_village';
                    });
                }
                assert.deepEqual(web.learnedFrame(unseen, actor, ctx.currentPlayer), actual, 'hidden information: ' + at);
                testedPrivacy.add(G.phase);
            }
            phases.add(G.phase === 'payday' ? `payday/${G.paydayState.playerStates[actor].step}` : G.phase);
            // Use sampled play on half the deals to cover more branches, even though UI defaults to argmax.
            const rng = seed % 4 === 3 ? reference.samplerRng(seed, steps) : null;
            const index = reference.decide(referenceNet, expected.x, expected.a, rng).index;
            const [name, arg] = actual.candidates[index].move;
            const result = game.moves[name]({ G, ctx, events, playerID: String(actor) }, ...(arg === undefined ? [] : [arg]));
            assert.notEqual(typeof result, 'string', 'execution: ' + at);
            match.step(index);
            assert.deepEqual(G.dealRuntime, match.runtime, 'deal RNG: ' + at);
            steps++;
        }
        assert.equal(G.phase, 'gameEnd');
        assert.equal(G.round, 9);
        if (seed === 71) assert.deepEqual([...searchedRounds], [3, 8]);
        const referenceResult = match.result();
        for (const [rank, { playerIndex, score }] of G.finalScores.entries()) {
            assert.equal(score, referenceResult.points[playerIndex]);
            assert.equal(rank + 1, referenceResult.ranks[playerIndex]);
        }
        assert.deepEqual(G.learnedMatch.actions.map(({ move, args }) => [move, ...args]), match.actions);
        const replay = JSON.parse(web.learnedReplayJSON(G.learnedMatch, G.finalScores));
        assert.equal(replay.seed, seed);
        assert.equal(replay.ruleset, 'r3');
        assert.equal(replay.policy, spec.name);
        assert.equal(replay.policyNickname, 'Garnet');
        assert.equal(replay.policyRuleset, spec.ruleset);
        assert.equal(replay.policySha256, spec.sha256);
        assert.deepEqual(replay.meta, {
            ruleset: 'r3',
            model: spec.name,
            modelNickname: 'Garnet',
            modelRuleset: 'r3',
            modelSha256: spec.sha256,
        });
        assert.equal(replay.actions.length, steps);
        const replayGame = web.createLearnedGame(replay.seed, replay.selection);
        const replayed = replayGame.setup({ ctx });
        ctx.currentPlayer = String(replayed.startPlayer);
        for (const { move, player, args } of replay.actions) {
            assert.notEqual(typeof replayGame.moves[move]({ G: replayed, ctx, events, playerID: player }, ...args), 'string');
        }
        assert.deepEqual(replayed.finalScores, G.finalScores, 'replay scores: ' + seed);
        checked += steps;
        console.log(`seed=${seed}: 9 rounds, ${steps} matching decisions`);
    }
    assert.ok(checkedAfterReshuffle, 'no search tested after reshuffle');
    console.log(`Parity passed: ${checked} decisions across ${phases.size} phases (${[...phases].join(', ')}).`);
} finally {
    await rm(temp, { recursive: true, force: true });
}
