import fs from 'node:fs';
import { expect, test } from 'vitest';
import { Match } from './learnedSearchEngine.mjs';
import { loadNet } from './learnedPolicy';
import { createAssistJob } from './assistAnalysis';

const net = loadNet(JSON.parse(fs.readFileSync('public/ai/glory-r3-v3.json', 'utf8')));

function playTo(seed: number, stop: (m: any) => boolean) {
    const m: any = new Match(seed, false, 'glory', 3, 'r3');
    const actions: { round: number; player: string; move: string; args: (string | number)[] }[] = [];
    while (!m.done && !stop(m)) {
        const legal = m.legal();
        const move = legal[0].move;
        actions.push({ round: m.state.round, player: String(m.actor), move: move[0], args: move.length > 1 ? [move[1]] : [] });
        m.step(0);
    }
    return { m, actions };
}

test('上達モード：局面を作り直して候補手ごとの勝率と平均順位を出す', () => {
    const { m, actions } = playTo(4242, x => x.state.round >= 3 && x.state.phase === 'work' && x.actor === 0 && x.legal().length > 2);
    const moves = m.legal().map((c: any) => c.move);
    const { job } = createAssistJob({ position: actions.length, seed: 4242, actions, moves, worlds: 3 }, net);
    expect(job).not.toBeNull();
    let r = job!.result();
    expect(r.searched).toBe(true);
    expect(r.policy.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 5);
    while (!job!.done) job!.step();
    r = job!.result();
    expect(r.worlds).toBe(3);
    expect(r.best).not.toBeNull();
    const analyzed = r.win.filter(v => v !== null).length;
    expect(analyzed).toBe(Math.min(6, moves.length));
    for (const rank of r.rank) if (rank !== null) expect(rank).toBeGreaterThanOrEqual(1), expect(rank).toBeLessThanOrEqual(4);
    // 対象外の手をあとから足すと、同じ世界で調べ直す
    const outside = r.win.findIndex(v => v === null);
    if (outside >= 0) {
        job!.include(outside);
        expect(job!.done).toBe(false);
        while (!job!.done) job!.step();
        expect(job!.result().win[outside]).not.toBeNull();
        expect(job!.result().worlds).toBe(3);
    }
}, 120000);

test('上達モード：候補手が食い違えば調べない', () => {
    const { m, actions } = playTo(7, x => x.state.round >= 2 && x.state.phase === 'work' && x.actor === 0);
    const moves = m.legal().map((c: any) => c.move).slice(1);
    expect(createAssistJob({ position: actions.length, seed: 7, actions, moves, worlds: 2 }, net).job).toBeNull();
});
