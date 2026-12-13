import type { NetSpec } from './learnedPolicy';

export const LEARNED_MODEL = 'home-r3-ft-s1/policy-800.pt';
export const LEARNED_MODEL_NICKNAME = 'Garnet';
export const LEARNED_MODEL_SHA256 = 'c0422da5fb5ee167eb08fe266c0509412ab05e60af386c1ac67208392a8571ae';
export const LEARNED_MODEL_RULESET = 'r3';

export async function fetchLearnedSpec(): Promise<NetSpec> {
    const response = await fetch(`${import.meta.env.BASE_URL}ai/glory-r3-v3.json`);
    if (!response.ok) throw new Error('学習AIのファイルを読み込めませんでした');
    const spec: NetSpec & { name: string; nickname?: string; obs_version: number; ruleset: string; sha256: string } = await response.json();
    if (spec.name !== LEARNED_MODEL || spec.nickname !== LEARNED_MODEL_NICKNAME || spec.sha256 !== LEARNED_MODEL_SHA256 ||
        spec.obs_version !== 3 || spec.ruleset !== LEARNED_MODEL_RULESET || spec.width !== 64) {
        throw new Error('学習AIのファイルが対戦設定と一致しません');
    }
    return spec;
}
