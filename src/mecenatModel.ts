import { loadNet, type Net, type NetSpec } from './learnedPolicy';
import { MECENAT_OBSERVATION, MECENAT_OBSERVATION_SIZE, MECENAT_RULESET } from './mecenatObservation';

// メセナの学習AI。研究側 glory-rl の docs/research-state.md の表の「メセナ」の行。
// どちらもルール m1・観測 m1・幅64 の同じ形で、重みだけが違う。強いのは Bronze（Copper からの微調整、M2 で採用）。
export type MecenatModelId = 'copper' | 'bronze';

export interface MecenatModelInfo {
    id: MecenatModelId;
    model: string;
    nickname: string;
    sha256: string;
    file: string;
}

export const MECENAT_MODELS: Record<MecenatModelId, MecenatModelInfo> = {
    copper: {
        id: 'copper',
        model: 'mecenat-m1-R-s1/policy-2400.pt',
        nickname: 'Copper',
        sha256: '745c0cb0c3b84a229d9d55e7ff67ffaada51c1f74cc39ab24bfcf2ecc171f86d',
        file: 'ai/mecenat-m1-copper.json',
    },
    bronze: {
        id: 'bronze',
        model: 'mecenat-m2-c-s0/policy-800.pt',
        nickname: 'Bronze',
        sha256: '34e3ae691720ff0e43dcd8617ca5ba5a6fef645ea585692a1c214a8cbf3bc93b',
        file: 'ai/mecenat-m1-bronze.json',
    },
};

// 以前からの名前（Copper）。研究側との一致確認のスクリプトなどが使う。
export const MECENAT_MODEL = MECENAT_MODELS.copper.model;
export const MECENAT_MODEL_NICKNAME = MECENAT_MODELS.copper.nickname;
export const MECENAT_MODEL_SHA256 = MECENAT_MODELS.copper.sha256;
export const MECENAT_MODEL_FILE = MECENAT_MODELS.copper.file;

export function checkMecenatSpec(
    spec: NetSpec & { name?: string; nickname?: string; obs_version?: unknown; ruleset?: string; sha256?: string },
    id: MecenatModelId = 'copper',
): NetSpec {
    const info = MECENAT_MODELS[id];
    if (spec.name !== info.model || spec.nickname !== info.nickname || spec.sha256 !== info.sha256 ||
        spec.obs_version !== MECENAT_OBSERVATION || spec.ruleset !== MECENAT_RULESET ||
        spec.input_size !== MECENAT_OBSERVATION_SIZE || spec.width !== 64) {
        throw new Error('メセナの学習AIのファイルが対戦設定と一致しません');
    }
    return spec;
}

const requests = new Map<MecenatModelId, Promise<Net>>();

export function loadMecenatPolicy(id: MecenatModelId = 'copper'): Promise<Net> {
    let request = requests.get(id);
    if (!request) {
        request = fetch(`${import.meta.env.BASE_URL}${MECENAT_MODELS[id].file}`)
            .then(response => {
                if (!response.ok) throw new Error('メセナの学習AIのファイルを読み込めませんでした');
                return response.json();
            })
            .then(spec => loadNet(checkMecenatSpec(spec, id)))
            .catch(error => {
                requests.delete(id);
                throw error;
            });
        requests.set(id, request);
    }
    return request;
}

/** 対局ログの最初に残す、使ったモデルの記録。 */
export function mecenatModelLogText(seed: number, id: MecenatModelId = 'copper'): string {
    const info = MECENAT_MODELS[id];
    return `対戦AI: ${info.nickname}（${info.model}、ルール ${MECENAT_RULESET}、観測 ${MECENAT_OBSERVATION}、SHA-256 ${info.sha256}、配りの番号 ${seed}）`;
}
