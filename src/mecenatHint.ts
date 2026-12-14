// メセナのヒント（第1段階）：学習AIの方策だけを使う「AI の直感」。先読みはしないので、勝率や順位は出さない。
// 観測は Copper・Bronze の対戦と同じ Web の観測 m1 で、人間の席（P1）から見える情報だけを使う。
import { forward, type Net } from './learnedPolicy';
import { mecenatFrame, type MecenatMove } from './mecenatObservation';
import type { MecenatModelId } from './mecenatModel';
import type { GameState } from './types';

/** ヒントに使うモデル。研究側のメセナの現王者に揃える（変わったらここを変える） */
export const MECENAT_HINT_MODEL: MecenatModelId = 'bronze';

export interface PolicyHint {
    moves: MecenatMove[];
    /** 候補ごとの方策の確率（合計1）。勝率ではない */
    prob: number[];
}

/** seat の席から見た、いまの局面の候補と方策の確率 */
export function mecenatPolicyHint(net: Net, G: GameState, seat: number): PolicyHint {
    const frame = mecenatFrame(G, seat);
    const { logits } = forward(net, frame.x, frame.a);
    const max = Math.max(...logits);
    const exp = logits.map(l => Math.exp(l - max));
    const sum = exp.reduce((a, b) => a + b, 0);
    return { moves: frame.candidates.map(c => c.move), prob: exp.map(e => e / sum) };
}
