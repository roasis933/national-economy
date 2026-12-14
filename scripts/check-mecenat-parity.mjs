// メセナの学習AI（Copper・Bronze）の一致確認。
// 研究側 glory-rl の mecenat/match.ts（対局の枠、観測 m1）と policy.ts を読み込み、
// Web の src/mecenatObservation.ts・learnedPolicy.ts が、同じ手の列で1手ごとに
// 観測・候補の手・候補の特徴・推論・選ぶ手が一致することを確かめる。相手の手札などの隠れ情報が
// 観測に入らないことも確かめる。使い方：node scripts/check-mecenat-parity.mjs [../glory-rl]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const research = path.resolve(process.argv[2] ?? '../glory-rl');
const temp = await mkdtemp(path.join(tmpdir(), 'ne-mecenat-parity-'));
async function bundle(name, modules) {
    const outfile = path.join(temp, name + '.cjs');
    await build({
        stdin: { contents: modules.map(file => `export * from ${JSON.stringify(file)};`).join('\n'), resolveDir: process.cwd() },
        bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'error',
        nodePaths: [path.resolve('node_modules')],
        define: { __PROF__: 'false', 'import.meta.env': '{"BASE_URL":"/"}' },
    });
    return (await import(pathToFileURL(outfile).href)).default;
}
const sha = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex');
const clone = value => structuredClone(value);

try {
    // 研究側のエンジンの写し（mecenat/web）が、いまの Web のファイルと同じであること
    const pin = JSON.parse(await readFile(path.join(research, 'mecenat/web/PIN.json'), 'utf8'));
    const stale = [];
    for (const file of Object.keys(pin.files)) {
        const web = sha(await readFile(path.join('src', file), 'utf8'));
        const copy = sha(await readFile(path.join(research, 'mecenat/web', file), 'utf8'));
        if (web !== copy) stale.push(file);
    }
    assert.deepEqual(stale, [], 'research engine copy differs from Web src (update mecenat/web): ' + stale.join(', '));

    const reference = await bundle('reference', [path.join(research, 'mecenat/match.ts'), path.join(research, 'policy.ts')]);
    const web = await bundle('web', ['./src/mecenatObservation.ts', './src/learnedPolicy.ts', './src/mecenatModel.ts', './src/game.ts']);
    // Copper と Bronze の両方を、同じ手順で確かめる（どちらも観測 m1・幅64、重みだけ違う）
    for (const [modelId, exportName] of [['copper', 'Copper'], ['bronze', 'Bronze']]) {
    console.log(`--- ${exportName} ---`);
    const spec = JSON.parse(await readFile(new URL(`../public/ai/mecenat-m1-${modelId}.json`, import.meta.url), 'utf8'));
    web.checkMecenatSpec(spec, modelId);
    assert.throws(() => web.checkMecenatSpec(spec, modelId === 'copper' ? 'bronze' : 'copper'), 'spec must not pass as the other model');
    assert.equal(spec.input_size, reference.OBSERVATION_SIZE, 'observation size');
    assert.equal(web.MECENAT_OBSERVATION_SIZE, reference.OBSERVATION_SIZE, 'Web observation size');
    assert.deepEqual(web.MECENAT_CARDS, reference.CARDS, 'card dictionary');
    const referenceNet = reference.loadNet(spec);
    const webNet = web.loadNet(spec);

    let checked = 0;
    const phases = new Set();
    for (const seed of [7, 31, 71, 193, 1201, 20261214, 5300011, 5400017]) {
        const match = new reference.MecenatMatch(seed, true);
        const G = web.NationalEconomy.setup({ ctx: { numPlayers: 4 } }, { version: 'mecenat', dealSeed: seed });
        const ctx = { numPlayers: 4, currentPlayer: String(G.startPlayer), playOrderPos: G.startPlayer };
        const events = {
            endTurn({ next } = {}) {
                ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
                ctx.playOrderPos = Number(ctx.currentPlayer);
            },
            setActivePlayers() {},
        };
        const testedPrivacy = new Set();
        let steps = 0;
        while (!match.done) {
            const actor = match.actor;
            const at = `seed=${seed} step=${steps} round=${G.round} phase=${G.phase} seat=${actor}`;
            assert.equal(Number(ctx.currentPlayer), actor, 'actor: ' + at);
            const expected = match.observation();
            const actual = web.mecenatFrame(G, actor);
            assert.deepEqual(actual.x, expected.x, 'observation: ' + at);
            assert.deepEqual(actual.a, expected.a, 'features: ' + at);
            assert.deepEqual(actual.candidates.map(c => c.move), match.legal().map(c => c.move), 'moves: ' + at);
            for (const sampling of [false, true]) {
                const expectedDecision = reference.decide(referenceNet, expected.x, expected.a, sampling ? reference.samplerRng(seed, steps) : null);
                assert.deepEqual(web.decide(webNet, actual.x, actual.a, sampling ? web.samplerRng(seed, steps) : null), expectedDecision, 'inference: ' + at);
            }
            const argmax = reference.decide(referenceNet, expected.x, expected.a, null).index;
            const [moveName, arg] = match.legal()[argmax].move;
            assert.deepEqual(web.chooseMecenatMove(webNet, G, String(actor)), { moveName, args: arg === undefined ? [] : [arg] }, 'Copper move: ' + at);
            if (!testedPrivacy.has(G.phase)) {
                // 相手の手札の中身と順番、山札の順番、配りの乱数、ログを変えても、観測と候補は変わらない
                const unseen = clone(G);
                unseen.deck.reverse();
                unseen.dealRuntime.rng ^= 0xff15aa;
                unseen.log = [{ round: G.round, text: 'private diagnostic marker' }];
                for (const [seatId, player] of Object.entries(unseen.players)) {
                    if (Number(seatId) === actor) continue;
                    player.hand.reverse();
                    for (const card of player.hand) {
                        if (card.defId === '__consumable__') continue;
                        card.defId = card.defId === 'mc_potato_field' ? 'mc_cathedral' : 'mc_potato_field';
                        card.uid = 'hidden-' + card.uid;
                    }
                }
                assert.deepEqual(web.mecenatFrame(unseen, actor), actual, 'hidden information: ' + at);
                // 逆の確かめ：自分の手札を変えると観測は変わる（検査が効いていること）
                const own = clone(G);
                own.players[actor].hand.push({ uid: 'probe', defId: 'mc_cathedral' });
                assert.notDeepEqual(web.mecenatFrame(own, actor).x, actual.x, 'own hand must be observed: ' + at);
                testedPrivacy.add(G.phase);
            }
            phases.add(G.phase === 'payday' ? `payday/${G.paydayState.playerStates[actor].step}` : G.phase);
            // 席0・2は Copper（奇数の配りは抽選）、席1・3は Web の CPU（研究側の枠の相手と同じ選び方）
            const index = actor % 2 === 0
                ? reference.decide(referenceNet, expected.x, expected.a, seed % 2 ? reference.samplerRng(seed, steps) : null).index
                : match.choose(seed % 3 === 0 ? 'random' : 'heuristic');
            const [name, value] = actual.candidates[index].move;
            const result = web.NationalEconomy.moves[name]({ G, ctx, events, playerID: String(actor) }, ...(value === undefined ? [] : [value]));
            assert.notEqual(result, 'INVALID_MOVE', 'execution: ' + at);
            Object.assign(G, clone(G));
            match.step(index);
            assert.deepEqual(G.dealRuntime, match.runtime, 'deal RNG: ' + at);
            steps++;
        }
        assert.equal(G.phase, 'gameEnd');
        const referenceResult = match.result();
        for (const [rank, { playerIndex, score }] of G.finalScores.entries()) {
            assert.equal(score, referenceResult.points[playerIndex], `score seed=${seed}`);
            assert.equal(rank + 1, referenceResult.ranks[playerIndex], `rank seed=${seed}`);
        }
        checked += steps;
        console.log(`seed=${seed}: ${steps} matching decisions (privacy checked in ${testedPrivacy.size} phases)`);
    }
    // 研究側が書き出した照合用の対局（runs/export/Copper-m1-fixture.json）を、Web で打ち直して確かめる
    const exported = JSON.parse(await readFile(path.join(research, `runs/export/${exportName}-m1.json`), 'utf8'));
    assert.equal(exported.meta.sha256, spec.sha256, 'research export sha256');
    assert.deepEqual(exported.meta.cards, web.MECENAT_CARDS, 'research export card dictionary');
    assert.deepEqual(exported.net.tensors, spec.tensors, 'research export weights');
    const fixture = JSON.parse(await readFile(path.join(research, `runs/export/${exportName}-m1-fixture.json`), 'utf8'));
    let fixtureDecisions = 0;
    let fixtureTies = 0;
    for (const game of fixture.games) {
        const G = web.NationalEconomy.setup({ ctx: { numPlayers: 4 } }, { version: 'mecenat', dealSeed: game.seed });
        const ctx = { numPlayers: 4, currentPlayer: String(G.startPlayer), playOrderPos: G.startPlayer };
        const events = {
            endTurn({ next } = {}) {
                ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
                ctx.playOrderPos = Number(ctx.currentPlayer);
            },
            setActivePlayers() {},
        };
        assert.equal(game.moves.length, game.decisions.length, 'fixture length');
        game.decisions.forEach((d, i) => {
            const at = `fixture seed=${game.seed} step=${i}`;
            assert.equal(Number(ctx.currentPlayer), d.actor, 'actor: ' + at);
            const frame = web.mecenatFrame(G, d.actor);
            const dense = new Array(frame.x.length).fill(0);
            d.xi.forEach((index, k) => { dense[index] = d.xv[k]; });
            assert.deepEqual(frame.x, dense, 'observation: ' + at);
            assert.deepEqual(frame.a, d.a, 'features: ' + at);
            const { logits, value } = web.forward(webNet, frame.x, frame.a);
            logits.forEach((l, k) => assert.ok(Math.abs(l - d.logits[k]) < 1e-4, 'logits: ' + at));
            assert.ok(Math.abs(value - d.value) < 1e-4, 'value: ' + at);
            // 照合データの index は研究側の Node の play が選んだ手（policy.ts の decide）。Web の最有力の手と完全に一致すること
            const best = web.decide(webNet, frame.x, frame.a, null).index;
            if (best !== d.index) { fixtureTies++; if (fixtureTies <= 5) console.log(`mismatch ${at}: web ${best} vs fixture ${d.index}`); }
            assert.equal(game.moves[i], d.index, 'move index: ' + at);
            const [moveName, arg] = frame.candidates[d.index].move;
            const result = web.NationalEconomy.moves[moveName]({ G, ctx, events, playerID: String(d.actor) }, ...(arg === undefined ? [] : [arg]));
            assert.notEqual(result, 'INVALID_MOVE', 'execution: ' + at);
            Object.assign(G, clone(G));
            fixtureDecisions++;
        });
        assert.equal(G.phase, 'gameEnd', 'fixture end');
        const points = [...G.finalScores].sort((x, y) => x.playerIndex - y.playerIndex).map(s => s.score);
        assert.deepEqual(points, game.result.points, `fixture points seed=${game.seed}`);
        console.log(`fixture seed=${game.seed}: ${game.decisions.length} decisions match, points ${points.join('/')}`);
    }
    assert.equal(fixtureTies, 0, 'argmax must match the research Node play exactly');
    console.log(`Research fixture passed (${exportName}): ${fixture.games.length} games, ${fixtureDecisions} decisions (${fixtureTies} argmax mismatches).`);
    console.log(`Mecenat parity passed (${exportName}): ${checked} decisions across ${phases.size} phases (${[...phases].join(', ')}).`);
    }
} finally {
    await rm(temp, { recursive: true, force: true });
}
