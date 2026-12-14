import { loadNet, type Net, type NetSpec } from './learnedPolicy';
import { MECENAT_OBSERVATION, MECENAT_OBSERVATION_SIZE, MECENAT_RULESET } from './mecenatObservation';

// メセナの学習AI。研究側 glory-rl の docs/research-state.md の表の「Copper」（M1、総当たり1位）。
export const MECENAT_MODEL = 'mecenat-m1-R-s1/policy-2400.pt';
export const MECENAT_MODEL_NICKNAME = 'Copper';
export const MECENAT_MODEL_SHA256 = '745c0cb0c3b84a229d9d55e7ff67ffaada51c1f74cc39ab24bfcf2ecc171f86d';
export const MECENAT_MODEL_FILE = 'ai/mecenat-m1-copper.json';

export function checkMecenatSpec(spec: NetSpec & { name?: string; nickname?: string; obs_version?: unknown; ruleset?: string; sha256?: string }): NetSpec {
    if (spec.name !== MECENAT_MODEL || spec.nickname !== MECENAT_MODEL_NICKNAME || spec.sha256 !== MECENAT_MODEL_SHA256 ||
        spec.obs_version !== MECENAT_OBSERVATION || spec.ruleset !== MECENAT_RULESET ||
        spec.input_size !== MECENAT_OBSERVATION_SIZE || spec.width !== 64) {
        throw new Error('メセナの学習AIのファイルが対戦設定と一致しません');
    }
    return spec;
}

let request: Promise<Net> | undefined;

export function loadMecenatPolicy(): Promise<Net> {
    request ??= fetch(`${import.meta.env.BASE_URL}${MECENAT_MODEL_FILE}`)
        .then(response => {
            if (!response.ok) throw new Error('メセナの学習AIのファイルを読み込めませんでした');
            return response.json();
        })
        .then(spec => loadNet(checkMecenatSpec(spec)))
        .catch(error => {
            request = undefined;
            throw error;
        });
    return request;
}

/** 対局ログの最初に残す、使ったモデルの記録。 */
export function mecenatModelLogText(seed: number): string {
    return `対戦AI: ${MECENAT_MODEL_NICKNAME}（${MECENAT_MODEL}、ルール ${MECENAT_RULESET}、観測 ${MECENAT_OBSERVATION}、SHA-256 ${MECENAT_MODEL_SHA256}、配りの番号 ${seed}）`;
}
