import assert from 'node:assert/strict';
import { mkdtemp, readFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

// Compile both implementations into temporary files outside either checkout.
const research = path.resolve(process.argv[2] ?? '../glory-rl');
const temp = await mkdtemp(path.join(tmpdir(), 'ne-learned-parity-'));
const outputs = [];
async function bundle(name, modules) {
    const outfile = path.join(temp, name + '.cjs');
    outputs.push(outfile);
    await build({
        stdin: {
            contents: modules.map(file => `export * from ${JSON.stringify(file)};`).join('\n'),
            resolveDir: process.cwd(),
        },
        bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'error',
        define: { __PROF__: 'false' },
    });
    return (await import(pathToFileURL(outfile).href)).default;
}

try {
    const reference = await bundle('reference', [path.join(research, 'environment.ts'), path.join(research, 'policy.ts')]);
    const web = await bundle('web', ['./src/learnedMatch.ts', './src/learnedObservation.ts', './src/learnedPolicy.ts']);
    const spec = JSON.parse(await readFile(new URL('../public/ai/glory-r2-v3.json', import.meta.url), 'utf8'));
    const referenceNet = reference.loadNet(spec);
    const webNet = web.loadNet(spec);
    let checked = 0;
    const phases = new Set();

    // The original research engine matches payment rules by card name. Web intentionally
    // differs only when a card named モダニズム建設 is being built with an ordinary action.
    for (const action of ['build', 'gl_modernism_construction']) {
        const match = new reference.Match(7, true, 'glory', 3, 'r2');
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
    }
    console.log('Modernism payment: same observation, ordinary build rejects the premature confirmation on Web.');

    for (const seed of [7, 31, 71, 193, 1201, 20261209, 5300011, 5400017]) {
        const match = new reference.Match(seed, true, 'glory', 3, 'r2');
        const game = web.createLearnedGame(seed, 'argmax');
        const ctx = { numPlayers: 4, currentPlayer: '0', playOrderPos: 0 };
        const G = game.setup({ ctx });
        ctx.currentPlayer = String(G.startPlayer);
        const events = { endTurn({ next } = {}) {
            ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
            ctx.playOrderPos = Number(ctx.currentPlayer);
        } };
        const testedPrivacy = new Set();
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
        const referenceResult = match.result();
        for (const [rank, { playerIndex, score }] of G.finalScores.entries()) {
            assert.equal(score, referenceResult.points[playerIndex]);
            assert.equal(rank + 1, referenceResult.ranks[playerIndex]);
        }
        assert.deepEqual(G.learnedMatch.actions.map(({ move, args }) => [move, ...args]), match.actions);
        const replay = JSON.parse(web.learnedReplayJSON(G.learnedMatch, G.finalScores));
        assert.equal(replay.seed, seed);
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
    console.log(`Parity passed: ${checked} decisions across ${phases.size} phases (${[...phases].join(', ')}).`);
} finally {
    await Promise.all(outputs.map(file => unlink(file).catch(error => { if (error.code !== 'ENOENT') throw error; })));
    await rmdir(temp);
}
