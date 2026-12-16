import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BASE_CARD_DEFS } from './base_cards';
import { GLORY_CARD_DEFS } from './glory_cards';
import { MECENAT_CARD_DEFS } from './mecenat_cards';
import { CONSUMABLE_DEF_ID } from './cards';
import { NationalEconomy, calculateScores } from './game';
import { buildPlayerScoreExhibition } from './board/scoreTimeline';
import { getThemedCardImagePathForCard, toAssetUrl } from './themeUtils';
import { soundManager } from './SoundManager';
import {
    preloadDirectAdvice,
    requestDirectAdvice,
    resetDirectAdviceClientForTest,
} from './directAdviceClient';
import { decide, loadNet } from './learnedPolicy';
import { learnedFrame } from './learnedObservation';
import { createLearnedGame } from './learnedMatch';
import { mecenatFrame } from './mecenatObservation';
import { checkMecenatSpec, MECENAT_MODELS } from './mecenatModel';
import { Match as GloryEngineMatch, searchDecide as gloryEngineSearchDecide, loadNet as gloryEngineLoadNet } from './learnedSearchEngine.mjs';
import { MecenatMatch as MecenatEngineMatch, decide as mecenatEngineDecide, loadNet as mecenatEngineLoadNet } from './mecenatSearchEngine.mjs';
import type { GameState } from './types';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

function makeCard(defId: string, uid: string) {
    return { uid, defId };
}

function makeBuildingSlot(defId: string, uid: string) {
    return { card: makeCard(defId, uid), workerPlaced: false };
}

function assertExhibitionIdentity(G: GameState, pid: number) {
    const official = calculateScores(G).find(s => s.playerIndex === pid)!;
    expect(official).toBeTruthy();
    const exh = buildPlayerScoreExhibition(G, pid, `P${pid + 1}`);

    expect(exh.totalScore).toBe(official.score);
    expect(exh.buildingBaseTotal).toBe(official.breakdown.buildingVP);
    expect(exh.moneyVP).toBe(official.breakdown.moneyVP);
    expect(exh.debtVP).toBe(official.breakdown.debtVP);

    const cardBaseSum = exh.cards.reduce((sum, c) => sum + c.baseVP, 0);
    const cardBonusSum = exh.cards.reduce((sum, c) => sum + c.bonusVP, 0);
    expect(cardBaseSum).toBe(exh.buildingBaseTotal);
    expect(cardBonusSum).toBe(exh.buildingBonusTotal);
    for (const c of exh.cards) {
        expect(c.totalVP).toBe(c.baseVP + c.bonusVP);
    }

    const sumOfParts =
        exh.buildingBaseTotal +
        exh.buildingBonusTotal +
        exh.moneyVP +
        exh.vpTokenBasePoints +
        exh.debtVP;
    expect(sumOfParts).toBe(exh.totalScore);
    return exh;
}

describe('回帰テスト 1: 全3作品・全カード画像パス解決と実ファイル存在（欠損0件）', () => {
    const editions = [
        { name: '無印 (base)', defs: BASE_CARD_DEFS },
        { name: 'グローリー (glory)', defs: GLORY_CARD_DEFS },
        { name: 'メセナ (mecenat)', defs: MECENAT_CARD_DEFS },
    ] as const;
    const themes = ['default', 'paper', 'japanese', 'watercolor'] as const;

    it('toAssetUrl は BASE_URL を安全に付与し、二重付与や外部URL破壊を起こさない', () => {
        const base = import.meta.env.BASE_URL || '/';
        expect(toAssetUrl('/cards/paper_png/mecenat/accounting_office.png')).toBe(
            `${base}cards/paper_png/mecenat/accounting_office.png`,
        );
        expect(toAssetUrl('cards/paper_png/mecenat/accounting_office.png')).toBe(
            `${base}cards/paper_png/mecenat/accounting_office.png`,
        );
        expect(toAssetUrl(`${base}cards/paper_png/mecenat/accounting_office.png`)).toBe(
            `${base}cards/paper_png/mecenat/accounting_office.png`,
        );
        expect(toAssetUrl('https://example.com/a.png')).toBe('https://example.com/a.png');
        expect(toAssetUrl('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA');
        expect(toAssetUrl('')).toBe('');
    });

    it.each(editions)('$name の全カードが全テーマで実在ファイルへ解決される', ({ defs }) => {
        const base = import.meta.env.BASE_URL || '/';
        const missing: string[] = [];

        for (const def of defs) {
            for (const theme of themes) {
                const rawPath = getThemedCardImagePathForCard({ defId: def.id }, theme);
                expect(rawPath, `${def.id} (${theme})`).toBeTruthy();
                const assetUrl = toAssetUrl(rawPath!);
                expect(assetUrl.startsWith(base), `${def.id} (${theme}): ${assetUrl}`).toBe(true);

                const relFromPublic = assetUrl.slice(base.length).replace(/^\/+/, '');
                const absPath = path.join(PUBLIC_DIR, relFromPublic);
                if (!fs.existsSync(absPath)) {
                    missing.push(`${def.id} [${theme}] -> ${relFromPublic}`);
                }
            }
        }
        expect(missing).toEqual([]);
    });

    it('buildPlayerScoreExhibition が全3作品すべてのカードで BASE_URL 付きの実在画像パスを返す', () => {
        const base = import.meta.env.BASE_URL || '/';
        for (const [version, defs] of [
            ['base', BASE_CARD_DEFS],
            ['glory', GLORY_CARD_DEFS],
            ['mecenat', MECENAT_CARD_DEFS],
        ] as const) {
            const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version });
            G.players['0'].buildings = defs.map((d, i) => makeBuildingSlot(d.id, `${version}-${i}`));
            G.finalScores = calculateScores(G);
            const exh = buildPlayerScoreExhibition(G, 0, 'P1');
            expect(exh.cards).toHaveLength(defs.length);
            for (const item of exh.cards) {
                expect(item.imagePath.startsWith(base), `${version}:${item.defId} -> ${item.imagePath}`).toBe(true);
                const relFromPublic = item.imagePath.slice(base.length).replace(/^\/+/, '');
                expect(fs.existsSync(path.join(PUBLIC_DIR, relFromPublic)), `${version}:${item.defId} (${relFromPublic})`).toBe(true);
            }
        }
    });
});

describe('回帰テスト 2: リザルト得点内訳の完全一致（全3作品・全特殊ボーナスカード）', () => {
    it('メセナ実機スクショ再現（会計事務所＋勝利点カード6枚）で内訳合計 160 VP が1点もズレない', () => {
        const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version: 'mecenat' });
        const p0 = G.players['0'];
        p0.buildings = [
            makeBuildingSlot('mc_petrochemical_complex', 'b1'), // 28
            makeBuildingSlot('mc_amusement_park', 'b2'), // 24
            makeBuildingSlot('mc_accounting_office', 'b3'), // 12 + bonus 20
            makeBuildingSlot('mc_fish_farm', 'b4'), // 12
        ];
        p0.money = 44;
        p0.vpTokens = 6; // 2 sets * 10 = 20 VP
        p0.unpaidDebts = 0;
        p0.hand = [];
        G.finalScores = calculateScores(G);

        const exh = assertExhibitionIdentity(G, 0);
        expect(exh.buildingBaseTotal).toBe(76);
        expect(exh.buildingBonusTotal).toBe(20);
        expect(exh.moneyVP).toBe(44);
        expect(exh.vpTokenBasePoints).toBe(20);
        expect(exh.totalScore).toBe(160);
        expect(exh.vpTokenExtraNote).toBe('会計事務所のボーナスに同額加算');

        const acct = exh.cards.find(c => c.defId === 'mc_accounting_office')!;
        expect(acct.baseVP).toBe(12);
        expect(acct.bonusVP).toBe(20);
        expect(acct.totalVP).toBe(32);
        expect(acct.bonusNote).toBe('勝利点カード得点2倍');
    });

    it('メセナ全特殊ボーナスカード（会計事務所・墓地×2・鉄道駅×2・植物園・輸出港・投資銀行・大聖堂・博物館）が1点もズレない', () => {
        const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version: 'mecenat' });
        const p0 = G.players['0'];
        // 農業3軒以上、工業2軒以上、売却不可4軒以上、建物6軒以上、手札0枚をすべて同時達成
        p0.buildings = [
            makeBuildingSlot('mc_accounting_office', 'mc1'), // VP12, unsellable, +tokenVP(11)
            makeBuildingSlot('mc_cemetery', 'mc2'), // VP8, unsellable, +8
            makeBuildingSlot('mc_cemetery', 'mc3'), // VP8, unsellable, +8 (メセナは各軒加算)
            makeBuildingSlot('mc_train_station', 'mc4'), // VP18, unsellable, +18
            makeBuildingSlot('mc_train_station', 'mc5'), // VP18, unsellable, +18 (メセナは各軒加算)
            makeBuildingSlot('mc_botanical_garden', 'mc6'), // VP22, unsellable, +22
            makeBuildingSlot('mc_export_port', 'mc7'), // VP24, unsellable, +24
            makeBuildingSlot('mc_investment_bank', 'mc8'), // VP30, unsellable, +30
            makeBuildingSlot('mc_cathedral', 'mc9'), // VP50, unsellable
            makeBuildingSlot('mc_museum', 'mc10'), // VP34, unsellable
            makeBuildingSlot('mc_old_town', 'mc11'), // VP10, farm+factory+unsellable
            makeBuildingSlot('mc_old_town', 'mc12'), // VP10, farm+factory+unsellable
            makeBuildingSlot('mc_potato_field', 'mc13'), // VP6, farm
        ];
        p0.hand = [];
        p0.vpTokens = 4; // 10 + 1 = 11 VP
        p0.money = 17;
        p0.unpaidDebts = 2; // -6 VP
        G.finalScores = calculateScores(G);

        const exh = assertExhibitionIdentity(G, 0);
        // 11 + 8 + 8 + 18 + 18 + 22 + 24 + 30 = 139
        expect(exh.buildingBonusTotal).toBe(139);
        expect(exh.cards.filter(c => c.defId === 'mc_cemetery').map(c => c.bonusVP)).toEqual([8, 8]);
        expect(exh.cards.filter(c => c.defId === 'mc_train_station').map(c => c.bonusVP)).toEqual([18, 18]);
        expect(exh.cards.find(c => c.defId === 'mc_botanical_garden')!.bonusVP).toBe(22);
        expect(exh.cards.find(c => c.defId === 'mc_export_port')!.bonusVP).toBe(24);
        expect(exh.cards.find(c => c.defId === 'mc_investment_bank')!.bonusVP).toBe(30);
    });

    it('グローリー全7種の特殊ボーナスカード（消費者組合・ギルドホール・象牙の塔・革命広場・収穫祭・技術展示会・浄火の神殿）が1点もズレない', () => {
        const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version: 'glory' });
        const p0 = G.players['0'];
        p0.buildings = [
            makeBuildingSlot('gl_consumers_coop', 'g1'), // +18 (farm VP >= 20)
            makeBuildingSlot('gl_guild_hall', 'g2'), // +20 (farm & factory)
            makeBuildingSlot('gl_ivory_tower', 'g3'), // +22 (vpTokens >= 7)
            makeBuildingSlot('gl_revolution_square', 'g4'), // +18 (human workers >= 5)
            makeBuildingSlot('gl_harvest_festival', 'g5'), // +26 (consumables >= 4)
            makeBuildingSlot('gl_tech_exhibition', 'g6'), // +24 (factory VP >= 30)
            makeBuildingSlot('gl_greenhouse', 'g7'), // farm VP 18
            makeBuildingSlot('gl_village', 'g8'), // farm VP 6 (total farm = 24)
            makeBuildingSlot('gl_locomotive_factory', 'g9'), // factory VP 24
            makeBuildingSlot('gl_studio', 'g10'), // factory VP 8 (total factory = 32)
        ];
        p0.workers = 6;
        p0.robotWorkers = 1; // human = 5
        p0.vpTokens = 7; // 20 + 1 = 21 VP
        p0.hand = [
            makeCard(CONSUMABLE_DEF_ID, 'c1'),
            makeCard(CONSUMABLE_DEF_ID, 'c2'),
            makeCard(CONSUMABLE_DEF_ID, 'c3'),
            makeCard(CONSUMABLE_DEF_ID, 'c4'),
        ];
        p0.money = 12;
        p0.unpaidDebts = 1;

        // 浄火の神殿（唯一の売却不可）は P1 で検証
        const p1 = G.players['1'];
        p1.buildings = [
            makeBuildingSlot('gl_temple_of_purification', 't1'), // +30
            makeBuildingSlot('gl_village', 't2'),
        ];
        p1.money = 9;
        p1.vpTokens = 3; // 10 VP

        G.finalScores = calculateScores(G);

        const exh0 = assertExhibitionIdentity(G, 0);
        expect(exh0.buildingBonusTotal).toBe(18 + 20 + 22 + 18 + 26 + 24);

        const exh1 = assertExhibitionIdentity(G, 1);
        expect(exh1.buildingBonusTotal).toBe(30);
        expect(exh1.cards.find(c => c.defId === 'gl_temple_of_purification')!.bonusVP).toBe(30);
    });

    it('無印全5種の特殊ボーナス＋不動産屋2軒重複＋法律事務所免除が1点もズレない', () => {
        const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version: 'base' });
        const p0 = G.players['0'];
        p0.buildings = [
            makeBuildingSlot('real_estate', 'r1'), // 8 * 3 = 24
            makeBuildingSlot('real_estate', 'r2'), // 重複分は 0
            makeBuildingSlot('agri_coop', 'r3'), // 3 * 3 = 9
            makeBuildingSlot('labor_union', 'r4'), // 4 * 6 = 24
            makeBuildingSlot('headquarters', 'r5'), // 7 unsellable * 6 = 42
            makeBuildingSlot('railroad', 'r6'), // 1 factory * 8 = 8
            makeBuildingSlot('law_office', 'r7'), // unsellable, exempts up to 5 debts
            makeBuildingSlot('factory', 'r8'), // factory
        ];
        p0.workers = 4;
        p0.hand = [
            makeCard(CONSUMABLE_DEF_ID, 'bc1'),
            makeCard(CONSUMABLE_DEF_ID, 'bc2'),
            makeCard(CONSUMABLE_DEF_ID, 'bc3'),
        ];
        p0.money = 25;
        p0.unpaidDebts = 7; // 5 exempted -> 2 effective -> -6 VP
        G.finalScores = calculateScores(G);

        const exh = assertExhibitionIdentity(G, 0);
        expect(exh.buildingBonusTotal).toBe(24 + 9 + 24 + 42 + 8);
        expect(exh.exemptedDebts).toBe(5);
        expect(exh.debtVP).toBe(-6);
        const realEstates = exh.cards.filter(c => c.defId === 'real_estate');
        expect(realEstates.map(c => c.bonusVP)).toEqual([24, 0]);
        expect(realEstates[1].bonusNote).toBe('重複分は基本点のみ');
    });
});

describe('回帰テスト 3: SoundManager の接続済み GainNode 音量上書き防止', () => {
    it('接続済みの GainNode に対して attachBgmGain を再呼び出ししてもクロスフェード中の音量が跳ねない', () => {
        const sm = soundManager as unknown as {
            audioCtx: unknown;
            bgmGains: WeakMap<HTMLAudioElement, { gain: { value: number; setValueAtTime: ReturnType<typeof vi.fn> } }>;
            attachBgmGain: (audio: HTMLAudioElement, initialLevel: number) => void;
            setAudioLevel: (audio: HTMLAudioElement, level: number) => void;
        };

        const prevCtx = sm.audioCtx;
        const fakeAudio = { volume: 1 } as unknown as HTMLAudioElement;
        const setValueAtTime = vi.fn((val: number) => {
            fakeGain.gain.value = val;
        });
        const fakeGain = { gain: { value: 0.03, setValueAtTime } };

        try {
            sm.audioCtx = { currentTime: 1.5 };
            sm.bgmGains.set(fakeAudio, fakeGain);

            // クロスフェード途中（0.03）に目標音量（0.14）で attachBgmGain が呼ばれても上書きしない
            sm.attachBgmGain(fakeAudio, 0.14);
            expect(setValueAtTime).not.toHaveBeenCalled();
            expect(fakeGain.gain.value).toBeCloseTo(0.03, 6);

            // 明示的な setAudioLevel（ミュート・スライダー変更）では更新される
            sm.setAudioLevel(fakeAudio, 0.25);
            expect(setValueAtTime).toHaveBeenCalledWith(0.25, 1.5);
            expect(fakeGain.gain.value).toBeCloseTo(0.25, 6);
        } finally {
            sm.bgmGains.delete(fakeAudio);
            sm.audioCtx = prevCtx;
        }
    });
});

describe('回帰テスト 4: directAdviceClient は Worker 失敗時にメインスレッド同期推論せず安全停止する', () => {
    const origWorker = globalThis.Worker;
    const origFetch = globalThis.fetch;

    afterEach(() => {
        resetDirectAdviceClientForTest();
        globalThis.Worker = origWorker;
        globalThis.fetch = origFetch;
        vi.restoreAllMocks();
    });

    it('Worker 非対応環境では fetch やメインスレッド同期推論を行わず null を返す', async () => {
        const fetchSpy = vi.fn();
        globalThis.fetch = fetchSpy as unknown as typeof fetch;
        // @ts-expect-error test override
        globalThis.Worker = undefined;

        await expect(preloadDirectAdvice('glory')).resolves.toBeUndefined();
        const res = await requestDirectAdvice({
            stateKey: 'test-no-worker',
            game: 'mecenat',
            x: [0],
            a: [[1, 1, 0]],
            moves: [['placeWorker', 'quarry']],
            observationMs: 0.2,
        });
        expect(res).toBeNull();
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('Worker がエラーを返した場合もメインスレッドへフォールバックせず null で安全停止する', async () => {
        const fetchSpy = vi.fn();
        globalThis.fetch = fetchSpy as unknown as typeof fetch;

        class FailingWorker {
            private listeners = new Map<string, ((ev: any) => void)[]>();
            addEventListener(type: string, cb: (ev: any) => void) {
                const list = this.listeners.get(type) ?? [];
                list.push(cb);
                this.listeners.set(type, list);
            }
            postMessage(msg: any) {
                queueMicrotask(() => {
                    const cbs = this.listeners.get('message') ?? [];
                    if (msg.type === 'infer') {
                        cbs.forEach(cb => cb({ data: { type: 'error', requestId: msg.requestId, stateKey: msg.stateKey, message: 'boom' } }));
                    } else if (msg.type === 'preload') {
                        cbs.forEach(cb => cb({ data: { type: 'preload_error', id: msg.id, game: msg.game, message: 'boom' } }));
                    }
                });
            }
            terminate() {}
        }

        // @ts-expect-error test mock
        globalThis.Worker = FailingWorker;

        await expect(preloadDirectAdvice('mecenat')).resolves.toBeUndefined();
        const res = await requestDirectAdvice({
            stateKey: 'test-worker-error',
            game: 'mecenat',
            x: [0],
            a: [[1, 1, 0]],
            moves: [['placeWorker', 'quarry']],
            observationMs: 0.2,
        });
        expect(res).toBeNull();
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('正常な Worker 応答時は推論結果を返し LRU キャッシュが効く', async () => {
        let postCount = 0;
        class OkWorker {
            private listeners = new Map<string, ((ev: any) => void)[]>();
            addEventListener(type: string, cb: (ev: any) => void) {
                const list = this.listeners.get(type) ?? [];
                list.push(cb);
                this.listeners.set(type, list);
            }
            postMessage(msg: any) {
                postCount += 1;
                queueMicrotask(() => {
                    const cbs = this.listeners.get('message') ?? [];
                    if (msg.type === 'infer') {
                        cbs.forEach(cb => cb({
                            data: {
                                type: 'result',
                                requestId: msg.requestId,
                                stateKey: msg.stateKey,
                                bestIndex: 1,
                                modelInitMs: 0,
                                inferenceMs: 0.4,
                                searchMs: 0,
                                wasCold: false,
                            },
                        }));
                    }
                });
            }
            terminate() {}
        }

        // @ts-expect-error test mock
        globalThis.Worker = OkWorker;

        const params = {
            stateKey: 'test-worker-ok',
            game: 'glory' as const,
            x: [0],
            a: [[1, 1, 0], [1, 2, 0]],
            moves: [['placeWorker', 'quarry'], ['placeWorker', 'mine']] as [string, string][],
            observationMs: 0.3,
        };
        const first = await requestDirectAdvice(params);
        expect(first?.bestIndex).toBe(1);
        expect(first?.move).toEqual(['placeWorker', 'mine']);
        expect(first?.timing.searchMs).toBe(0);
        expect(postCount).toBe(1);

        const second = await requestDirectAdvice(params);
        expect(second?.bestIndex).toBe(1);
        expect(postCount).toBe(1); // キャッシュヒットで再推論なし
    });
});

describe('回帰テスト 5: 助言 AI（直接推論）パリティ＆情報境界（playerView 下の消費財整合含む）', () => {
    const glorySpec = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'ai/glory-r3-v3.json'), 'utf8'));
    const gloryWebNet = loadNet(glorySpec);
    const gloryRefNet = gloryEngineLoadNet(glorySpec);

    const bronzeSpec = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, MECENAT_MODELS.bronze.file), 'utf8'));
    const bronzeWebNet = loadNet(checkMecenatSpec(bronzeSpec, 'bronze'));
    const bronzeRefNet = mecenatEngineLoadNet(bronzeSpec);

    it('Glory (Garnet): 探索なし方策との候補・選択一致、隠れ情報摂動不変性、playerView 一致', () => {
        const seed = 71;
        const match = new GloryEngineMatch(seed, true, 'glory', 3, 'r3');
        const game = createLearnedGame(seed, 'argmax');
        const ctx = { numPlayers: 4, currentPlayer: '0', playOrderPos: 0 };
        const G = game.setup!({ ctx } as any) as GameState;
        ctx.currentPlayer = String(G.startPlayer);
        ctx.playOrderPos = G.startPlayer;
        const events = {
            endTurn({ next }: { next?: string } = {}) {
                ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
                ctx.playOrderPos = Number(ctx.currentPlayer);
            },
            setActivePlayers() {},
        };

        const checkedPhases = new Set<string>();
        const noSearchOptions = { worlds: 0, phases: [] as string[], margin: 0, minWorlds: 0, stages: [] as number[], threads: 1 };
        let steps = 0;
        while (!(match as any).done && steps < 180) {
            const actor = match.actor;
            const refObs = match.observation();
            const refLegal = match.legal().map((c: any) => c.move);
            const refDecision = gloryEngineSearchDecide(match, gloryRefNet, noSearchOptions, { rng: 1, uid: 0 });
            expect(refDecision.searched).toBe(false);

            const webFrame = learnedFrame(G, actor, ctx.currentPlayer);
            const webDecision = decide(gloryWebNet, webFrame.x, webFrame.a, null);

            // 研究側の探索なし方策と候補・特徴量・選択が完全一致
            expect(webFrame.candidates.map(c => c.move)).toEqual(refLegal);
            expect(webFrame.x).toEqual(refObs.x);
            expect(webFrame.a).toEqual(refObs.a);
            expect(webDecision.index).toBe(refDecision.index);

            // 相手手札・山札順・乱数・ログの摂動および playerView 下でも助言が完全一致
            if (!checkedPhases.has(G.phase)) {
                const perturbed = structuredClone(G);
                perturbed.deck.reverse();
                if (perturbed.dealRuntime) perturbed.dealRuntime.rng ^= 0x5a3c11;
                perturbed.log = [{ round: G.round, text: 'secret' }];
                for (const [seatId, player] of Object.entries(perturbed.players)) {
                    if (Number(seatId) === actor) continue;
                    player.hand.reverse();
                    for (const card of player.hand) {
                        card.defId = card.defId === 'gl_village' ? CONSUMABLE_DEF_ID : 'gl_village';
                        card.uid = `perturbed-${card.uid}`;
                    }
                }
                const pertFrame = learnedFrame(perturbed, actor, ctx.currentPlayer);
                const pertDecision = decide(gloryWebNet, pertFrame.x, pertFrame.a, null);
                expect(pertFrame).toEqual(webFrame);
                expect(pertDecision.index).toBe(webDecision.index);

                const viewed = NationalEconomy.playerView!({ G, ctx: ctx as any, playerID: String(actor) });
                const viewedFrame = learnedFrame(viewed, actor, ctx.currentPlayer);
                const viewedDecision = decide(gloryWebNet, viewedFrame.x, viewedFrame.a, null);
                expect(viewedFrame).toEqual(webFrame);
                expect(viewedDecision.index).toBe(webDecision.index);

                checkedPhases.add(G.phase);
            }

            const [moveName, arg] = webFrame.candidates[webDecision.index].move;
            (game.moves as any)[moveName]({ G, ctx, events, playerID: String(actor) }, ...(arg === undefined ? [] : [arg]));
            (match as any).step(refDecision.index);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(50);
        expect(checkedPhases.size).toBeGreaterThanOrEqual(3);
    });

    it('Mecenat (Bronze): 探索なし方策との候補・選択一致、隠れ情報摂動不変性、playerView 下の消費財枚数整合', () => {
        const seed = 193;
        const match = new MecenatEngineMatch(seed, true);
        const G = NationalEconomy.setup!({ ctx: { numPlayers: 4 } } as any, { version: 'mecenat', dealSeed: seed });
        const ctx = { numPlayers: 4, currentPlayer: String(G.startPlayer), playOrderPos: G.startPlayer };
        const events = {
            endTurn({ next }: { next?: string } = {}) {
                ctx.currentPlayer = next ?? String((Number(ctx.currentPlayer) + 1) % 4);
                ctx.playOrderPos = Number(ctx.currentPlayer);
            },
            setActivePlayers() {},
        };

        const checkedPhases = new Set<string>();
        let verifiedMixedOpponentHand = false;
        let steps = 0;

        while (!match.done && steps < 220) {
            const actor = match.actor;
            const refObs = match.observation();
            const refLegal = match.legal().map((c: any) => c.move);
            const refDecision = mecenatEngineDecide(bronzeRefNet, refObs.x, refObs.a, null);

            const webFrame = mecenatFrame(G, actor);
            const webDecision = decide(bronzeWebNet, webFrame.x, webFrame.a, null);

            // 研究側の探索なし方策と候補・特徴量・選択が完全一致
            expect(webFrame.candidates.map(c => c.move)).toEqual(refLegal);
            expect(webFrame.x).toEqual(refObs.x);
            expect(webFrame.a).toEqual(refObs.a);
            expect(webDecision.index).toBe(refDecision.index);

            const opponentHasMixedConsumable = Object.entries(G.players).some(([seatId, pl]) => {
                if (Number(seatId) === actor) return false;
                const cons = pl.hand.filter(c => c.defId === CONSUMABLE_DEF_ID).length;
                return cons > 0 && cons < pl.hand.length;
            });

            if (!checkedPhases.has(G.phase) || (opponentHasMixedConsumable && !verifiedMixedOpponentHand)) {
                // 相手手札の非消費財種別・順序、山札順、dealRuntime.rng、ログを摂動しても不変
                const perturbed = structuredClone(G);
                perturbed.deck.reverse();
                if (perturbed.dealRuntime) perturbed.dealRuntime.rng ^= 0x77c123;
                perturbed.log = [{ round: G.round, text: 'secret-mecenat' }];
                for (const [seatId, player] of Object.entries(perturbed.players)) {
                    if (Number(seatId) === actor) continue;
                    player.hand.reverse();
                    for (const card of player.hand) {
                        if (card.defId === CONSUMABLE_DEF_ID) continue;
                        card.defId = card.defId === 'mc_potato_field' ? 'mc_cathedral' : 'mc_potato_field';
                        card.uid = `perturbed-${card.uid}`;
                    }
                }
                const pertFrame = mecenatFrame(perturbed, actor);
                const pertDecision = decide(bronzeWebNet, pertFrame.x, pertFrame.a, null);
                expect(pertFrame).toEqual(webFrame);
                expect(pertDecision.index).toBe(webDecision.index);

                // playerView 下でも消費財枚数を含む観測・候補・直接推論結果が生 G と完全一致
                const viewed = NationalEconomy.playerView!({ G, ctx: ctx as any, playerID: String(actor) });
                for (const [seatId, player] of Object.entries(viewed.players)) {
                    if (Number(seatId) === actor) continue;
                    const rawCons = G.players[seatId].hand.filter(c => c.defId === CONSUMABLE_DEF_ID).length;
                    const viewedCons = player.hand.filter(c => c.defId === CONSUMABLE_DEF_ID).length;
                    expect(viewedCons).toBe(rawCons);
                    for (const c of player.hand) {
                        expect(c.defId === CONSUMABLE_DEF_ID || c.defId === 'HIDDEN').toBe(true);
                    }
                }
                const viewedFrame = mecenatFrame(viewed, actor);
                const viewedDecision = decide(bronzeWebNet, viewedFrame.x, viewedFrame.a, null);
                expect(viewedFrame).toEqual(webFrame);
                expect(viewedDecision.index).toBe(webDecision.index);

                checkedPhases.add(G.phase);
                if (opponentHasMixedConsumable) verifiedMixedOpponentHand = true;
            }

            const [moveName, arg] = webFrame.candidates[webDecision.index].move;
            (NationalEconomy.moves as any)[moveName]({ G, ctx, events, playerID: String(actor) }, ...(arg === undefined ? [] : [arg]));
            Object.assign(G, structuredClone(G));
            match.step(refDecision.index);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(50);
        expect(checkedPhases.size).toBeGreaterThanOrEqual(3);
        expect(verifiedMixedOpponentHand).toBe(true);
    });
});
