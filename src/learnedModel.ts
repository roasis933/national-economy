import type { NetSpec } from './learnedPolicy';

export const LEARNED_MODEL = 'home-p4-16-v3-ft-lr1e4/policy-800.pt';
export const LEARNED_MODEL_SHA256 = '017bfc557e8a081da16b5b6d6c6e012fa805ab183abb4b4927e4bea0dc5d65d5';

export async function fetchLearnedSpec(): Promise<NetSpec> {
    const response = await fetch(`${import.meta.env.BASE_URL}ai/glory-r2-v3.json`);
    if (!response.ok) throw new Error('学習AIのファイルを読み込めませんでした');
    const spec: NetSpec & { name: string; obs_version: number; ruleset: string; sha256: string } = await response.json();
    if (spec.name !== LEARNED_MODEL || spec.sha256 !== LEARNED_MODEL_SHA256 ||
        spec.obs_version !== 3 || spec.ruleset !== 'r2' || spec.width !== 64) {
        throw new Error('学習AIのファイルが対戦設定と一致しません');
    }
    return spec;
}
