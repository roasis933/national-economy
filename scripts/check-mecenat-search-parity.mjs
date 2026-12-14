// メセナの上達モード（先読み）の一致確認。研究側 glory-rl の採用版（2ad5873、64 世界）の mecenat/search.ts・match.ts・policy.ts と、
// Web の src/mecenatAssistAnalysis.ts（＋写し src/mecenatSearchEngine.mjs）を比べる。
//  1. 写しが、研究の採用版から作り直したものと同じ（手で書き換えていない）。
//  2. 記録した手の打ち直し（replayAcceptedMove）が、研究の step() と同じ局面・同じ混ぜ直しの追跡・同じ世界を作る。
//  3. 同じ局面・同じ探索の乱数で、Web の調べ物が研究の searchDecide と、選ぶ手・gains・gainSe・gainN・
//     ロールアウトの数まで一致する（刈り込みで早く終わる局面・64 世界まで調べる局面・第一候補から離れる局面・
//     混ぜ直しの後の局面を含む）。
//  4. 隠れた情報（相手の手札・山札の順と中身・配りの乱数）を変えても、Web の調べ物の結果は変わらない。
// 使い方：node scripts/check-mecenat-search-parity.mjs [../glory-rl]
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { generateMecenatSearchEngine, MECENAT_SEARCH_REVISION, stageMecenatSearch } from './import-mecenat-search.mjs';

const research = path.resolve(process.argv[2] ?? '../glory-rl');
const temp = await mkdtemp(path.join(tmpdir(), 'ne-mecenat-search-parity-'));
async function bundle(name, contents, resolveDir) {
    const outfile = path.join(temp, name + '.cjs');
    await build({
        stdin: { contents, resolveDir }, bundle: true, platform: 'node', format: 'cjs', outfile, logLevel: 'error',
        nodePaths: [path.resolve('node_modules')], define: { __PROF__: 'false' },
    });
    return (await import(pathToFileURL(outfile).href)).default;
}

try {
    // 1. 写しが作り直しと同じ
    const fresh = await generateMecenatSearchEngine(research);
    const current = await readFile(new URL('../src/mecenatSearchEngine.mjs', import.meta.url), 'utf8');
    assert.equal(current.replace(/\r\n/g, '\n'), fresh.replace(/\r\n/g, '\n'), 'src/mecenatSearchEngine.mjs differs from a fresh import');
    console.log(`engine copy matches glory-rl ${MECENAT_SEARCH_REVISION}`);

    // 研究の採用版（手を入れていない元のまま）
    const staged = path.join(temp, 'research');
    await stageMecenatSearch(staged, research);
    const ref = await bundle('reference', [
        "export { MecenatMatch } from './mecenat/match';",
        "export { searchDecide } from './mecenat/search';",
        "export { perturbHidden } from './mecenat/perturb';",
        "export { loadNet, decide } from './policy';",
    ].join('\n'), staged);
    const web = await bundle('web', [
        "export * from './src/mecenatAssistAnalysis';",
        "export { MecenatMatch, loadNet as engineLoadNet } from './src/mecenatSearchEngine.mjs';",
    ].join('\n'), process.cwd());

    const spec = JSON.parse(await readFile(new URL('../public/ai/mecenat-m1-bronze.json', import.meta.url), 'utf8'));
    const refNet = ref.loadNet(spec);
    const webNet = web.engineLoadNet(spec);
    const opts = { ...web.MECENAT_SEARCH_OPTIONS, phases: [...web.MECENAT_SEARCH_OPTIONS.phases], stages: [...web.MECENAT_SEARCH_OPTIONS.stages] };
    assert.deepEqual(opts, { worlds: 64, phases: ['work'], margin: 2, topk: 4, minWorlds: 8, stages: [16, 32] }, 'adopted settings');

    const runJob = (match, request, rng) => {
        const job = new web.MecenatAssistJob(request, match, webNet, rng);
        while (!job.done) job.step();
        return job;
    };
    const plain = value => JSON.parse(JSON.stringify(value, (k, v) => v instanceof Map ? [...v] : v instanceof Set ? [...v] : v));

    // 局面の元：研究の Bronze の照合データの4局（全席 Bronze）と、席0を従来の CPU にした対局
    const fixture = JSON.parse(await readFile(path.join(research, 'runs/export/Bronze-m1-fixture.json'), 'utf8'));
    const games = fixture.games.map(g => ({ seed: g.seed, pick: (m, step) => g.moves[step] }));
    for (const seed of [41, 20261214]) games.push({ seed, pick: m => m.actor === 0 ? m.choose('heuristic') : ref.decide(refNet, m.observation().x, m.observation().a, null).index });

    const stats = { replayed: 0, compared: 0, early8: 0, early16: 0, full: 0, switched: 0, afterReshuffle: 0, perturbed: 0 };
    let probe = 0;
    for (const { seed, pick } of games) {
        const refMatch = new ref.MecenatMatch(seed);
        const webMatch = new web.MecenatMatch(seed);
        const actions = [];
        let step = 0;
        while (!refMatch.done) {
            // 2. 打ち直しが研究の step() と同じ局面と追跡を作る
            assert.deepEqual(plain(webMatch.state), plain(refMatch.state), `state seed=${seed} step=${step}`);
            assert.deepEqual(plain(webMatch.reshuffle ?? null), plain(refMatch.reshuffle ?? null), `reshuffle seed=${seed} step=${step}`);
            assert.equal(webMatch.actor, refMatch.actor);
            const frame = refMatch.observation();
            if (refMatch.state.phase === 'work' && frame.a.length > 1 && probe++ % 5 === 0) {
                // 3. 同じ局面・同じ乱数で、研究の searchDecide と Web の調べ物を比べる（Web の局面は記録から作り直す）
                const rng = { rng: (seed ^ Math.imul(step + 1, 0x9e3779b1)) >>> 0, uid: 0 };
                const expected = ref.searchDecide(refMatch, refNet, opts, { ...rng });
                const replayed = web.replayMecenatMatch(seed, actions);
                const moves = replayed.legal().map(c => c.move);
                assert.deepEqual(moves, refMatch.legal().map(c => c.move), `moves seed=${seed} step=${step}`);
                const job = runJob(replayed, { position: actions.length, seed, actions, moves }, { ...rng });
                const actual = job.decision();
                const at = `search seed=${seed} step=${step} round=${refMatch.state.round}`;
                assert.equal(expected.searched, true, at);
                assert.equal(actual.index, expected.index, 'index: ' + at);
                assert.deepEqual(actual.gains, expected.gains, 'gains: ' + at);
                assert.deepEqual(actual.gainSe, expected.gainSe, 'gainSe: ' + at);
                assert.deepEqual(actual.gainN, expected.gainN, 'gainN: ' + at);
                assert.equal(actual.rollouts, expected.rollouts, 'rollouts: ' + at);
                const result = job.result();
                assert.equal(result.complete, true, at);
                assert.equal(result.best, expected.index, at);
                const policyN = expected.gainN[actual.policyIndex];
                if (policyN === 8) stats.early8++; else if (policyN === 16) stats.early16++; else stats.full++;
                if (expected.index !== actual.policyIndex) stats.switched++;
                if (refMatch.reshuffle) stats.afterReshuffle++;
                // 判定のために足した手は、推奨と研究の値を変えない
                const extra = moves.findIndex((_, i) => !result.evaluated.includes(i));
                if (extra >= 0) {
                    job.include(extra);
                    while (!job.done) job.step();
                    assert.deepEqual(job.decision(), actual, 'late include must not change the decision: ' + at);
                    assert.equal(job.result().n[extra], result.worlds, 'late include fills every world: ' + at);
                }
                stats.compared++;
                // 4. 隠れた情報を変えても、調べ物の結果は変わらない（研究の m3.test.ts と同じ摂動）
                if (stats.compared % 3 === 1) {
                    const copy = new web.MecenatMatch(seed);
                    Object.assign(copy.state, structuredClone(replayed.state));
                    copy.forTest(replayed.actor);
                    copy.steps = replayed.steps;
                    copy.reshuffle = replayed.reshuffle;
                    ref.perturbHidden(copy, { rng: 77 + stats.compared, uid: 0 });
                    assert.notDeepEqual(plain(copy.state.deck), plain(replayed.state.deck), 'perturbation changes the deck');
                    const other = runJob(copy, { position: actions.length, seed, actions, moves }, { ...rng });
                    const b = other.result();
                    assert.deepEqual(other.decision(), actual, 'hidden information changed the search: ' + at);
                    assert.deepEqual([b.n, b.win, b.rank, b.best, b.loss], [result.n, result.win, result.rank, result.best, result.loss],
                        'hidden information changed the estimates: ' + at);
                    stats.perturbed++;
                }
            }
            const index = pick(refMatch, step);
            const move = refMatch.legal()[index].move;
            actions.push({ round: refMatch.state.round, player: String(refMatch.actor), move: move[0], args: move.length > 1 && move[1] !== undefined ? [move[1]] : [] });
            refMatch.step(index);
            webMatch.replayAcceptedMove(move);
            step++;
        }
        assert.deepEqual(webMatch.result().ranks, refMatch.result().ranks, `result seed=${seed}`);
        stats.replayed += step;
        console.log(`seed=${seed}: ${step} moves replayed, ${stats.compared} searches compared so far`);
    }
    console.log(JSON.stringify(stats));
    assert.ok(stats.compared >= 30, 'enough searches');
    assert.ok(stats.early8 > 0 && stats.full > 0, 'both early stops and full searches');
    assert.ok(stats.switched > 0, 'some searches leave the policy move');
    assert.ok(stats.afterReshuffle > 0, 'some searches after a reshuffle');
    assert.ok(stats.perturbed >= 10, 'hidden-information checks');
    console.log('mecenat search parity: OK');
} finally {
    await rm(temp, { recursive: true, force: true });
}
