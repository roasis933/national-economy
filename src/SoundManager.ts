// ============================================================
// SoundManager.ts  –  音声管理ユーティリティ（段階的BGM・クロスフェード・質感SE）
// ============================================================
import { CARD_SFX_FAMILIES, type CardSfxFamily } from './sfxMap';
import {
    type AnimSpeed,
    animSpeedToLegacyDelay,
    delayToAnimSpeed,
    loadAnimSpeed,
    saveAnimSpeed,
} from './board/speedConfig';

/** Viteのベースパスを取得（GitHub Pages対応） */
const BASE = import.meta.env.BASE_URL || '/';

/** 効果音の種類（共通の音＋演出用拡張SE） */
export type SFXType =
    | 'click' | 'draw' | 'discard' | 'build' | 'cancel' | 'place' | 'marker'
    | 'coin_get' | 'coin_many' | 'coin_pay' | 'payday' | 'sell' | 'debt' | 'error'
    | 'round_start' | 'win'
    | 'stamp' | 'hire' | 'turn_yours' | 'vp_gain' | 'final_round' | 'result_tick' | 'result_fanfare';

/** MP3ファイルを持つ共通SE */
const MP3_SFX_TYPES: SFXType[] = [
    'click', 'draw', 'discard', 'build', 'cancel', 'place', 'marker',
    'coin_get', 'coin_many', 'coin_pay', 'payday', 'sell', 'debt', 'error',
    'round_start', 'win',
];

/** Web Audio 合成で鳴らす拡張SE（物理＋音楽的フィードバック） */
const SYNTH_SFX_TYPES = new Set<SFXType>([
    'stamp', 'hire', 'turn_yours', 'vp_gain', 'final_round', 'result_tick', 'result_fanfare',
]);

/** ピッチ微変化を付与する繰り返しSE（単調さ防止） */
const PITCH_JITTER_SFX = new Set<string>([
    'click', 'draw', 'discard', 'place', 'coin_get', 'coin_pay', 'stamp',
]);

export type BgmScene =
    | 'home'
    | 'early'
    | 'mid'
    | 'late'
    | 'tokyo_early'
    | 'tokyo_mid'
    | 'tokyo_late'
    | 'result_reveal'
    | 'result_browse';

const SCENE_TRACKS: Record<BgmScene, { src: string; loop: boolean }> = {
    home: { src: `${BASE}audio/scenes/bgm_scene_home.mp3`, loop: true },
    early: { src: `${BASE}audio/scenes/bgm_scene_early.mp3`, loop: true },
    mid: { src: `${BASE}audio/scenes/bgm_scene_mid.mp3`, loop: true },
    late: { src: `${BASE}audio/scenes/bgm_scene_late.mp3`, loop: true },
    tokyo_early: { src: `${BASE}audio/tokyo/bgm_tokyo_early.mp3`, loop: true },
    tokyo_mid: { src: `${BASE}audio/tokyo/bgm_tokyo_mid.mp3`, loop: true },
    tokyo_late: { src: `${BASE}audio/tokyo/bgm_tokyo_late.mp3`, loop: true },
    result_reveal: { src: `${BASE}audio/scenes/bgm_scene_result_reveal.mp3`, loop: false },
    result_browse: { src: `${BASE}audio/scenes/bgm_scene_result_browse.mp3`, loop: true },
};

export function roundToBgmScene(round: number): BgmScene {
    if (round <= 3) return 'early';
    if (round <= 6) return 'mid';
    return 'late';
}

export function roundToTokyoBgmScene(round: number): BgmScene {
    if (round <= 3) return 'tokyo_early';
    if (round <= 6) return 'tokyo_mid';
    return 'tokyo_late';
}

/** 鳴らせる音の名前（共通の音＋カードの系統の音 card_<系統>） */
type SoundName = SFXType | `card_${CardSfxFamily}`;

const ALL_MP3_SOUNDS: SoundName[] = [
    ...MP3_SFX_TYPES,
    ...CARD_SFX_FAMILIES.map(f => `card_${f}` as const),
];

export interface PlayOptions {
    /** 何秒後に鳴らすか（AudioContext の時刻で指定するので、ずれない） */
    delay?: number;
    /** 効果音の音量設定に掛ける倍率（CPU の手番は小さめ、など） */
    volume?: number;
    /** 同じ音をこの間隔（ミリ秒）より短く続けて鳴らさない */
    minGapMs?: number;
    /** 再生速度 / ピッチ倍率（連続獲得時の上昇演出など） */
    playbackRate?: number;
    /** ピッチの微小な揺らぎ幅（例: 0.03 = ±3%） */
    pitchJitter?: number;
}

/** 確認用：実際に鳴らそうとした音の記録（最新200件）。ブラウザのテストから window.__neSfxLog で読める */
export interface SfxLogEntry { name: SoundName; at: number; delay: number; volume: number }
const SFX_LOG_MAX = 200;
const MAX_ACTIVE_VOICES = 10;

function applyAmbientAudioSession() {
    try {
        const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
        if (session && session.type !== 'ambient') session.type = 'ambient';
    } catch {
        // ignore unsupported browsers
    }
}

class SoundManager {
    private bgm: HTMLAudioElement | null = null;
    private fadingBgm: HTMLAudioElement | null = null;
    private bgmGains = new WeakMap<HTMLAudioElement, GainNode>();
    private fadeRafId: number | null = null;
    private currentScene: BgmScene | null = null;
    private currentBgmSrc: string | null = null;
    private duckFactor: number = 1;
    private duckTimer: ReturnType<typeof setTimeout> | null = null;

    /** 効果音用 AudioContext + マスターバス（コンプレッサー） */
    private audioCtx: AudioContext | null = null;
    private sfxBus: GainNode | null = null;
    private sfxBuffers = new Map<SoundName, Promise<AudioBuffer | null>>();
    private lastPlayed = new Map<SoundName, number>();
    private activeVoices = 0;

    private cardSfxEnabled: boolean = true;
    private sfxVolume: number = 0.5;
    private bgmVolume: number = 0.14;
    private cpuMoveDelay: number = 500;
    private animSpeed: AnimSpeed = 'standard';
    private isMuted: boolean = false;
    private unlocked: boolean = false;

    /** BGMトラック定義（先頭に自動・場面連動を配置、既存曲はすべて維持） */
    public readonly bgmTracks = [
        // --- 場面連動（自動） ---
        { id: 'auto', name: '自動（進行に合わせて変化）', src: `${BASE}audio/scenes/bgm_scene_early.mp3`, category: '場面連動' },
        // --- オリジナルBGM ---
        { id: 'relax', name: 'Relaxing (Default)', src: `${BASE}audio/bgm_relax.mp3`, category: 'オリジナル' },
        { id: 'fast', name: 'Fast Paced', src: `${BASE}audio/bgm_fast.mp3`, category: 'オリジナル' },
        { id: 'upbeat', name: 'Upbeat', src: `${BASE}audio/bgm_upbeat.mp3`, category: 'オリジナル' },
        { id: 'jazz', name: 'Jazz Lounge', src: `${BASE}audio/bgm_jazz.mp3`, category: 'オリジナル' },
        // --- ポケモン 赤緑/FRLG ---
        { id: 'pkmn_masara', name: 'マサラタウン', src: `${BASE}audio/pokemon_bgm/tracks/01_masara_town_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_route1_rg', name: '1ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/05_route1_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_guren', name: 'グレンタウン', src: `${BASE}audio/pokemon_bgm/tracks/11_guren_town_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_tokiwa', name: 'トキワシティ', src: `${BASE}audio/pokemon_bgm/tracks/18_tokiwa_city_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_kuchiba', name: 'クチバシティ', src: `${BASE}audio/pokemon_bgm/tracks/25_kuchiba_city_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_opening_rg', name: 'オープニング初代', src: `${BASE}audio/pokemon_bgm/tracks/32_opening_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_tamamushi', name: 'タマムシシティ', src: `${BASE}audio/pokemon_bgm/tracks/40_tamamushi_city_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_otsukimiyama', name: 'おつきみやま', src: `${BASE}audio/pokemon_bgm/tracks/47_otsukimi_yama_rgfrlg.mp3`, category: '赤緑/FRLG' },
        { id: 'pkmn_shion', name: 'シオンタウン', src: `${BASE}audio/pokemon_bgm/tracks/53_shion_town_rgfrlg.mp3`, category: '赤緑/FRLG' },
        // --- ポケモン 金銀/HGSS ---
        { id: 'pkmn_pokecen_gs', name: 'ポケモンセンター', src: `${BASE}audio/pokemon_bgm/tracks/04_pokemon_center_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_yoshino', name: 'ヨシノシティ', src: `${BASE}audio/pokemon_bgm/tracks/10_yoshino_city_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_enju', name: 'エンジュシティ', src: `${BASE}audio/pokemon_bgm/tracks/17_enju_city_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_naminori_gs', name: 'なみのり', src: `${BASE}audio/pokemon_bgm/tracks/24_naminori_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_kikyou', name: 'キキョウシティ', src: `${BASE}audio/pokemon_bgm/tracks/31_kikyou_city_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_kogane', name: 'コガネシティ', src: `${BASE}audio/pokemon_bgm/tracks/39_kogane_city_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_ending_gs', name: 'エンディング', src: `${BASE}audio/pokemon_bgm/tracks/46_ending_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_route26', name: '26番道路', src: `${BASE}audio/pokemon_bgm/tracks/52_route26_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_kikyou2', name: 'キキョウシティ (2)', src: `${BASE}audio/pokemon_bgm/tracks/59_kikyou_city2_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_hiwada', name: 'ヒワダタウン', src: `${BASE}audio/pokemon_bgm/tracks/63_hiwada_town_gshgss.mp3`, category: '金銀/HGSS' },
        { id: 'pkmn_wakaba', name: 'ワカバタウン', src: `${BASE}audio/pokemon_bgm/tracks/67_wakaba_town_gshgss.mp3`, category: '金銀/HGSS' },
        // --- ポケモン RSE/ORAS ---
        { id: 'pkmn_fuen', name: 'フエンタウン', src: `${BASE}audio/pokemon_bgm/tracks/03_fuen_town_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_naminori_rse', name: 'なみのり', src: `${BASE}audio/pokemon_bgm/tracks/09_naminori_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_kanazumi', name: 'カナズミシティ', src: `${BASE}audio/pokemon_bgm/tracks/16_kanazumi_city_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_mishiro', name: 'ミシロタウン', src: `${BASE}audio/pokemon_bgm/tracks/23_mishiro_town_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_kaina', name: 'カイナシティ', src: `${BASE}audio/pokemon_bgm/tracks/30_kaina_city_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_hiwamaki', name: 'ヒワマキシティ', src: `${BASE}audio/pokemon_bgm/tracks/38_hiwamaki_city_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_touka', name: 'トウカシティ', src: `${BASE}audio/pokemon_bgm/tracks/45_touka_city_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_route101', name: '101ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/58_route101_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_touka2', name: 'トウカシティ (2)', src: `${BASE}audio/pokemon_bgm/tracks/62_touka_city2_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_mishiro2', name: 'ミシロタウン (2)', src: `${BASE}audio/pokemon_bgm/tracks/66_mishiro_town2_rseoras.mp3`, category: 'RSE/ORAS' },
        { id: 'pkmn_muro', name: 'ムロタウン', src: `${BASE}audio/pokemon_bgm/tracks/71_muro_town_rseoras.mp3`, category: 'RSE/ORAS' },
        // --- ポケモン DP/BDSP ---
        { id: 'pkmn_route209', name: '209ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/02_route209_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_kotobuki', name: 'コトブキシティ', src: `${BASE}audio/pokemon_bgm/tracks/08_kotobuki_city_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_mio', name: 'ミオシティ', src: `${BASE}audio/pokemon_bgm/tracks/15_mio_city_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_nagisa', name: 'ナギサシティ', src: `${BASE}audio/pokemon_bgm/tracks/22_nagisa_city_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_futaba', name: 'フタバタウン', src: `${BASE}audio/pokemon_bgm/tracks/29_futaba_town_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_route201', name: '201ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/37_route201_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_friendly_shop', name: 'フレンドリィショップ', src: `${BASE}audio/pokemon_bgm/tracks/44_friendly_shop_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_opening_dp', name: 'オープニング', src: `${BASE}audio/pokemon_bgm/tracks/57_opening_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_jitensha_dp', name: 'じてんしゃ', src: `${BASE}audio/pokemon_bgm/tracks/61_jitensha_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_mizuumi', name: 'みずうみ', src: `${BASE}audio/pokemon_bgm/tracks/65_mizuumi_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_hakutai', name: 'ハクタイシティ', src: `${BASE}audio/pokemon_bgm/tracks/70_hakutai_city_dpbdsp.mp3`, category: 'DP/BDSP' },
        { id: 'pkmn_masago', name: 'マサゴタウン', src: `${BASE}audio/pokemon_bgm/tracks/73_masago_town_dpbdsp.mp3`, category: 'DP/BDSP' },
        // --- ポケモン BW ---
        { id: 'pkmn_raimon', name: 'ライモンシティ', src: `${BASE}audio/pokemon_bgm/tracks/06_raimon_city_bw.mp3`, category: 'BW' },
        { id: 'pkmn_skyarrow', name: 'スカイアローブリッジ', src: `${BASE}audio/pokemon_bgm/tracks/07_sky_arrow_bridge_bw.mp3`, category: 'BW' },
        { id: 'pkmn_hiun', name: 'ヒウンシティ', src: `${BASE}audio/pokemon_bgm/tracks/12_hiun_city_bw.mp3`, category: 'BW' },
        { id: 'pkmn_kagome', name: 'カゴメタウン', src: `${BASE}audio/pokemon_bgm/tracks/13_kagome_town_bw.mp3`, category: 'BW' },
        { id: 'pkmn_marine_tube', name: 'マリンチューブ', src: `${BASE}audio/pokemon_bgm/tracks/14_marine_tube_bw.mp3`, category: 'BW' },
        { id: 'pkmn_sazanami', name: 'サザナミタウン', src: `${BASE}audio/pokemon_bgm/tracks/19_sazanami_town_bw.mp3`, category: 'BW' },
        { id: 'pkmn_sayonara', name: 'サヨナラ', src: `${BASE}audio/pokemon_bgm/tracks/20_sayonara_bw.mp3`, category: 'BW' },
        { id: 'pkmn_hiougi', name: 'ヒオウギシティ', src: `${BASE}audio/pokemon_bgm/tracks/21_hiougi_city_bw.mp3`, category: 'BW' },
        { id: 'pkmn_kanoko', name: 'カノコタウン', src: `${BASE}audio/pokemon_bgm/tracks/26_kanoko_town_bw.mp3`, category: 'BW' },
        { id: 'pkmn_yume_no_ato', name: '夢の跡地', src: `${BASE}audio/pokemon_bgm/tracks/27_yume_no_ato_bw.mp3`, category: 'BW' },
        { id: 'pkmn_jitensha_bw', name: 'じてんしゃ', src: `${BASE}audio/pokemon_bgm/tracks/28_jitensha_bw.mp3`, category: 'BW' },
        { id: 'pkmn_route10', name: '10ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/33_route10_bw.mp3`, category: 'BW' },
        { id: 'pkmn_route12', name: '12ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/34_route12_bw.mp3`, category: 'BW' },
        { id: 'pkmn_route1_bw', name: '1ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/35_route1_bw.mp3`, category: 'BW' },
        { id: 'pkmn_route2_bw', name: '2ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/36_route2_bw.mp3`, category: 'BW' },
        { id: 'pkmn_route6', name: '6ばんどうろ', src: `${BASE}audio/pokemon_bgm/tracks/41_route6_bw.mp3`, category: 'BW' },
        { id: 'pkmn_n_room', name: 'Nの部屋', src: `${BASE}audio/pokemon_bgm/tracks/42_n_room_bw.mp3`, category: 'BW' },
        { id: 'pkmn_inishie', name: 'いにしえのうた', src: `${BASE}audio/pokemon_bgm/tracks/43_inishie_no_uta_bw.mp3`, category: 'BW' },
        { id: 'pkmn_shippou', name: 'シッポウシティ', src: `${BASE}audio/pokemon_bgm/tracks/48_shippou_city_bw.mp3`, category: 'BW' },
        { id: 'pkmn_ryuurasen', name: 'リュウラセンの塔', src: `${BASE}audio/pokemon_bgm/tracks/49_ryuurasen_tower_bw.mp3`, category: 'BW' },
        { id: 'pkmn_yuruganu', name: '揺れぬ想い', src: `${BASE}audio/pokemon_bgm/tracks/50_yuruganu_omoi_bw.mp3`, category: 'BW' },
        { id: 'pkmn_kanawa', name: 'カナワタウン', src: `${BASE}audio/pokemon_bgm/tracks/51_kanawa_town_bw.mp3`, category: 'BW' },
        { id: 'pkmn_karakusa', name: 'カラクサタウン', src: `${BASE}audio/pokemon_bgm/tracks/54_karakusa_town_bw.mp3`, category: 'BW' },
        { id: 'pkmn_sangi', name: 'サンギタウン', src: `${BASE}audio/pokemon_bgm/tracks/55_sangi_town_bw.mp3`, category: 'BW' },
        { id: 'pkmn_souryuu', name: 'ソウリュウシティ (White)', src: `${BASE}audio/pokemon_bgm/tracks/56_souryuu_city_white_bw.mp3`, category: 'BW' },
        { id: 'pkmn_tachiwaki', name: 'タチワキシティ', src: `${BASE}audio/pokemon_bgm/tracks/60_tachiwaki_city_bw.mp3`, category: 'BW' },
        { id: 'pkmn_fukiyose', name: 'フキヨセシティ', src: `${BASE}audio/pokemon_bgm/tracks/64_fukiyose_city_bw.mp3`, category: 'BW' },
        { id: 'pkmn_pokemon_lab', name: 'ポケモン研究所', src: `${BASE}audio/pokemon_bgm/tracks/68_pokemon_lab_bw.mp3`, category: 'BW' },
        { id: 'pkmn_hodomoe', name: 'ホドモエシティ', src: `${BASE}audio/pokemon_bgm/tracks/69_hodomoe_city_bw.mp3`, category: 'BW' },
        { id: 'pkmn_kodai', name: '古代の城', src: `${BASE}audio/pokemon_bgm/tracks/72_kodai_no_shiro_bw.mp3`, category: 'BW' },
    ];

    private currentBgmIndex: number = 0; // Default to auto (stage-based BGM)
    private onTrackChangeCallbacks: ((index: number) => void)[] = [];

    constructor() {
        if (typeof localStorage !== 'undefined') {
            const trackId = localStorage.getItem('ne_bgm_track');
            if (trackId) {
                const trackIndex = this.bgmTracks.findIndex(t => t.id === trackId);
                if (trackIndex >= 0) this.currentBgmIndex = trackIndex;
            }
            const savedMute = localStorage.getItem('ne_muted');
            if (savedMute !== null) this.isMuted = savedMute === 'true';

            const savedSfxVol = localStorage.getItem('ne_sfx_vol');
            if (savedSfxVol !== null) this.sfxVolume = parseFloat(savedSfxVol);

            const savedBgmVol = localStorage.getItem('ne_bgm_vol');
            if (savedBgmVol !== null) this.bgmVolume = parseFloat(savedBgmVol);

            const savedCardSfx = localStorage.getItem('ne_card_sfx');
            if (savedCardSfx !== null) this.cardSfxEnabled = savedCardSfx === 'true';

            const savedCpuDelay = localStorage.getItem('ne_cpu_delay');
            if (savedCpuDelay !== null) {
                const parsed = parseInt(savedCpuDelay, 10);
                if (Number.isFinite(parsed)) this.cpuMoveDelay = parsed;
            }
        }
        this.animSpeed = loadAnimSpeed();

        applyAmbientAudioSession();
        if (typeof window !== 'undefined') {
            window.addEventListener('pointerdown', () => {
                this.unlockAudio();
                // If a scene BGM was queued before first gesture, attach Web Audio GainNode (iOS Safari fix) and resume
                if (this.bgm) {
                    if (!this.bgmGains.has(this.bgm)) {
                        const initialLevel = this.fadeRafId !== null
                            ? this.getAudioLevel(this.bgm)
                            : this.effectiveBgmVolume();
                        this.attachBgmGain(this.bgm, initialLevel);
                    }
                    if (this.bgm.paused && !this.isMuted && this.bgmVolume > 0) {
                        this.bgm.play().catch(() => {});
                    }
                }
            }, { capture: true });
        }
    }

    /** 効果音用の AudioContext + コンプレッサーバスを用意し、止まっていれば再開する */
    public unlockAudio(): AudioContext | null {
        applyAmbientAudioSession();
        this.unlocked = true;
        if (!this.audioCtx) {
            const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
            if (!Ctor) return null;
            try {
                this.audioCtx = new Ctor();
                const comp = this.audioCtx.createDynamicsCompressor();
                comp.threshold.setValueAtTime(-14, this.audioCtx.currentTime);
                comp.knee.setValueAtTime(16, this.audioCtx.currentTime);
                comp.ratio.setValueAtTime(6, this.audioCtx.currentTime);
                comp.attack.setValueAtTime(0.004, this.audioCtx.currentTime);
                comp.release.setValueAtTime(0.14, this.audioCtx.currentTime);

                const bus = this.audioCtx.createGain();
                bus.gain.setValueAtTime(1.0, this.audioCtx.currentTime);
                bus.connect(comp);
                comp.connect(this.audioCtx.destination);
                this.sfxBus = bus;
            } catch {
                return null;
            }
            ALL_MP3_SOUNDS.forEach(name => this.loadSFX(name));
        }
        if (this.audioCtx.state !== 'running') {
            this.audioCtx.resume().catch(() => {});
        }
        return this.audioCtx;
    }

    private loadSFX(type: SoundName): Promise<AudioBuffer | null> {
        let pending = this.sfxBuffers.get(type);
        if (!pending) {
            const ctx = this.audioCtx!;
            pending = fetch(`${BASE}audio/sfx/${type}.mp3`)
                .then(res => {
                    if (!res.ok) throw new Error(`HTTP ${res.status}`);
                    return res.arrayBuffer();
                })
                .then(data => ctx.decodeAudioData(data))
                .catch(() => null);
            this.sfxBuffers.set(type, pending);
        }
        return pending;
    }

    onTrackChange(cb: (index: number) => void) {
        this.onTrackChangeCallbacks.push(cb);
        return () => {
            this.onTrackChangeCallbacks = this.onTrackChangeCallbacks.filter(c => c !== cb);
        };
    }

    private notifyTrackChange(index: number) {
        this.onTrackChangeCallbacks.forEach(cb => cb(index));
    }

    private isAutoSceneMode(): boolean {
        return this.bgmTracks[this.currentBgmIndex]?.id === 'auto';
    }

    private isPokemonTrack(index: number): boolean {
        return this.bgmTracks[index]?.id.startsWith('pkmn_') ?? false;
    }

    private getNextTrackInCategory(currentIndex: number): number {
        const currentTrack = this.bgmTracks[currentIndex];
        if (!currentTrack) return currentIndex;
        const category = currentTrack.category;
        const categoryIndices = this.bgmTracks
            .map((t, i) => ({ track: t, index: i }))
            .filter(item => item.track.category === category)
            .map(item => item.index);
        const pos = categoryIndices.indexOf(currentIndex);
        return categoryIndices[(pos + 1) % categoryIndices.length];
    }

    private effectiveBgmVolume(): number {
        if (this.isMuted || this.bgmVolume <= 0) return 0;
        return Math.max(0, Math.min(1, this.bgmVolume * this.duckFactor));
    }

    /** iOS Safari では HTMLAudioElement.volume が読み取り専用のため、Web Audio GainNode 経由で音量・クロスフェードを制御する */
    private attachBgmGain(audio: HTMLAudioElement, initialLevel: number): void {
        if (this.bgmGains.has(audio)) {
            return;
        }
        const ctx = this.audioCtx;
        if (ctx && typeof ctx.createMediaElementSource === 'function') {
            try {
                const src = ctx.createMediaElementSource(audio);
                const gain = ctx.createGain();
                gain.gain.setValueAtTime(Math.max(0, Math.min(1, initialLevel)), ctx.currentTime);
                src.connect(gain);
                gain.connect(ctx.destination);
                this.bgmGains.set(audio, gain);
                audio.volume = 1;
                return;
            } catch {
                // fallback to HTMLAudioElement.volume
            }
        }
        audio.volume = Math.max(0, Math.min(1, initialLevel));
    }

    private setAudioLevel(audio: HTMLAudioElement, level: number): void {
        const clamped = Math.max(0, Math.min(1, level));
        const gain = this.bgmGains.get(audio);
        if (gain && this.audioCtx) {
            gain.gain.setValueAtTime(clamped, this.audioCtx.currentTime);
        } else {
            audio.volume = clamped;
        }
    }

    private getAudioLevel(audio: HTMLAudioElement): number {
        const gain = this.bgmGains.get(audio);
        return gain ? gain.gain.value : audio.volume;
    }

    private cancelFade() {
        if (this.fadeRafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.fadeRafId);
            this.fadeRafId = null;
        }
        if (this.fadingBgm) {
            try { this.fadingBgm.pause(); } catch {}
            this.fadingBgm = null;
        }
    }

    /** 2チャンネル・クロスフェードでBGMを切り替える */
    private crossfadeTo(src: string, loop: boolean, crossfadeMs = 900, onEnded?: () => void) {
        if (typeof Audio === 'undefined') return;
        if (this.bgm && this.currentBgmSrc === src && !this.bgm.paused) {
            this.bgm.loop = loop;
            return;
        }

        this.cancelFade();
        const prev = this.bgm;
        const next = new Audio(src);
        next.loop = loop;
        next.preload = 'auto';
        this.attachBgmGain(next, 0);
        if (onEnded) {
            next.addEventListener('ended', onEnded, { once: true });
        }

        this.fadingBgm = prev;
        this.bgm = next;
        this.currentBgmSrc = src;

        const targetVol = this.effectiveBgmVolume();
        if (targetVol > 0) {
            next.play().catch(() => {
                // Autoplay policy will resume on next pointerdown
            });
        }

        if (crossfadeMs <= 0 || typeof requestAnimationFrame !== 'function') {
            if (prev) {
                try { prev.pause(); } catch {}
            }
            this.fadingBgm = null;
            this.setAudioLevel(next, targetVol);
            return;
        }

        const startVolPrev = prev ? this.getAudioLevel(prev) : 0;
        const t0 = performance.now();
        const step = (now: number) => {
            const p = Math.min(1, (now - t0) / crossfadeMs);
            const curTarget = this.effectiveBgmVolume();
            const fadeIn = Math.sin(p * Math.PI * 0.5);
            const fadeOut = Math.cos(p * Math.PI * 0.5);
            if (this.bgm === next) {
                this.setAudioLevel(next, curTarget * fadeIn);
            }
            if (prev) {
                this.setAudioLevel(prev, startVolPrev * fadeOut);
            }
            if (p < 1) {
                this.fadeRafId = requestAnimationFrame(step);
            } else {
                if (prev) {
                    try { prev.pause(); } catch {}
                }
                if (this.fadingBgm === prev) this.fadingBgm = null;
                this.fadeRafId = null;
            }
        };
        this.fadeRafId = requestAnimationFrame(step);
    }

    /** 場面連動BGMを切り替える（自動モード時のみシーン曲を適用。結果発表は専用演出に同期） */
    public setScene(scene: BgmScene, options?: { crossfadeMs?: number; restart?: boolean; onEnded?: () => void }) {
        const prevScene = this.currentScene;
        this.currentScene = scene;

        // 手動選曲モード中：通常シーンは選択曲を維持（ただし結果発表の専用盛り上がりは一時的に使用可能）
        if (!this.isAutoSceneMode()) {
            if (scene === 'home') return;
            if (scene === 'result_reveal') {
                this.duckBGM(0.35, 1800);
                return;
            }
            if (!this.bgm || this.bgm.paused) {
                this.playBGM(this.currentBgmIndex);
            }
            return;
        }

        const info = SCENE_TRACKS[scene];
        if (!info) return;
        if (options?.restart && this.bgm && this.currentBgmSrc === info.src) {
            try {
                this.bgm.currentTime = 0;
                if (!this.isMuted && this.bgmVolume > 0) this.bgm.play().catch(() => {});
            } catch {}
            return;
        }
        if (prevScene === scene && this.bgm && !this.bgm.paused) return;

        const defaultFade = scene === 'result_reveal' ? 280 : scene === 'result_browse' ? 1100 : 950;
        this.crossfadeTo(info.src, info.loop, options?.crossfadeMs ?? defaultFade, options?.onEnded);
    }

    /** BGMを一時的に小さくする（ファンファーレ・最終ラウンドカットイン用） */
    public duckBGM(factor = 0.35, durationMs = 1400) {
        this.duckFactor = Math.max(0.1, Math.min(1, factor));
        if (this.bgm) this.setAudioLevel(this.bgm, this.effectiveBgmVolume());
        if (this.duckTimer) clearTimeout(this.duckTimer);
        this.duckTimer = setTimeout(() => {
            this.duckFactor = 1;
            if (this.bgm) this.setAudioLevel(this.bgm, this.effectiveBgmVolume());
            this.duckTimer = null;
        }, durationMs);
    }

    /** BGMをフェードアウト停止 */
    public stopBGM(fadeMs = 450) {
        if (!this.bgm) return;
        const target = this.bgm;
        this.bgm = null;
        this.currentBgmSrc = null;
        this.cancelFade();
        const startVol = this.getAudioLevel(target);
        if (fadeMs <= 0 || typeof requestAnimationFrame !== 'function') {
            try { target.pause(); } catch {}
            return;
        }
        const t0 = performance.now();
        const step = (now: number) => {
            const p = Math.min(1, (now - t0) / fadeMs);
            this.setAudioLevel(target, startVol * (1 - p));
            if (p < 1) {
                requestAnimationFrame(step);
            } else {
                try { target.pause(); } catch {}
            }
        };
        requestAnimationFrame(step);
    }

    /** BGMの再生開始（既存API互換） */
    playBGM(index?: number) {
        if (index !== undefined && index >= 0 && index < this.bgmTracks.length) {
            this.currentBgmIndex = index;
            try {
                localStorage.setItem('ne_bgm_track', this.bgmTracks[index].id);
            } catch {}
            this.notifyTrackChange(index);
        }

        if (this.isAutoSceneMode()) {
            this.setScene(this.currentScene ?? 'early');
            return;
        }

        const track = this.bgmTracks[this.currentBgmIndex];
        if (!track) return;
        const isPokemon = this.isPokemonTrack(this.currentBgmIndex);

        this.crossfadeTo(
            track.src,
            !isPokemon,
            600,
            isPokemon
                ? () => {
                    const nextIndex = this.getNextTrackInCategory(this.currentBgmIndex);
                    this.playBGM(nextIndex);
                }
                : undefined,
        );
    }

    /** ランダムにBGMを再生 */
    playRandomBGM() {
        const idx = Math.floor(Math.random() * this.bgmTracks.length);
        this.playBGM(idx);
        return idx;
    }

    getCurrentBGMIndex() {
        return this.currentBgmIndex;
    }

    /** 効果音の再生 */
    playSFX(type: SFXType, options?: PlayOptions) {
        this.play(type, options);
    }

    /** カードの系統ごとの音 */
    playCardSFX(family: CardSfxFamily, options?: PlayOptions) {
        if (!this.cardSfxEnabled) return;
        this.play(`card_${family}`, options);
    }

    private play(name: SoundName, options: PlayOptions = {}) {
        const delay = Math.max(0, options.delay ?? 0);
        const volume = Math.max(0, options.volume ?? 1);
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + delay * 1000;
        const minGap = options.minGapMs ?? 36;
        const last = this.lastPlayed.get(name);
        if (last !== undefined && now - last < minGap) return;
        this.lastPlayed.set(name, now);
        this.recordPlay({ name, at: Math.round(now), delay, volume });

        if (this.isMuted || this.sfxVolume <= 0) return;
        if (this.activeVoices >= MAX_ACTIVE_VOICES) return;

        const ctx = this.unlockAudio();
        if (!ctx) return;

        const dest = this.sfxBus ?? ctx.destination;

        // 拡張合成SE（物理＋音楽的報酬音）
        if (SYNTH_SFX_TYPES.has(name as SFXType)) {
            this.playMusicalSynth(ctx, dest, name as SFXType, delay, volume, options.playbackRate);
            return;
        }

        const jitter = options.pitchJitter ?? (PITCH_JITTER_SFX.has(name) ? 0.032 : 0);
        const rate = (options.playbackRate ?? 1) * (jitter > 0 ? (1 + (Math.random() * 2 - 1) * jitter) : 1);

        this.loadSFX(name).then(buffer => {
            if (this.isMuted || this.activeVoices >= MAX_ACTIVE_VOICES) return;
            if (!buffer) {
                if (!name.startsWith('card_')) this.playFallbackBeep(ctx, dest, name as SFXType);
                return;
            }
            const source = ctx.createBufferSource();
            const gain = ctx.createGain();
            source.buffer = buffer;
            source.playbackRate.value = Math.max(0.75, Math.min(1.45, rate));
            gain.gain.value = this.sfxVolume * volume;
            source.connect(gain);
            gain.connect(dest);
            this.activeVoices += 1;
            source.onended = () => {
                this.activeVoices = Math.max(0, this.activeVoices - 1);
            };
            const startAt = ctx.currentTime + delay;
            source.start(startAt);

            // 建設やまとまった資金獲得には控えめな音楽的報酬ハーモニーを添える
            if (name === 'build' && volume >= 0.85) {
                this.playMusicalAccent(ctx, dest, [523.25, 659.25, 783.99], startAt + 0.06, 0.16 * this.sfxVolume * volume, 0.24);
            } else if ((name === 'coin_get' || name === 'coin_many') && volume >= 0.85) {
                const notes = name === 'coin_many' ? [880, 1108.73, 1318.5] : [987.77, 1318.5];
                this.playMusicalAccent(ctx, dest, notes, startAt + 0.04, 0.1 * this.sfxVolume * volume, 0.16);
            }
        });
    }

    /** 温かいアコースティック風ハーモニーを添える（報酬感） */
    private playMusicalAccent(
        ctx: AudioContext,
        dest: AudioNode,
        freqs: number[],
        startAt: number,
        peakGain: number,
        noteDur: number,
    ) {
        freqs.forEach((f, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            const t = startAt + idx * 0.055;
            osc.frequency.setValueAtTime(f, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(peakGain, t + 0.012);
            g.gain.exponentialRampToValueAtTime(0.0001, t + noteDur);
            osc.connect(g);
            g.connect(dest);
            osc.start(t);
            osc.stop(t + noteDur + 0.02);
        });
    }

    /** 新規の質感・報酬系SE（Web Audio合成、音量・ルーム感を既存SEと整合） */
    private playMusicalSynth(
        ctx: AudioContext,
        dest: AudioNode,
        type: SFXType,
        delay: number,
        volume: number,
        rate = 1,
    ) {
        const t0 = ctx.currentTime + delay;
        const baseGain = this.sfxVolume * volume;
        if (baseGain <= 0.001) return;

        try {
            switch (type) {
                case 'stamp': {
                    // 軽い押印音（短く締まった木と紙の低域アタック）
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = 'triangle';
                    osc.frequency.setValueAtTime(195 * rate, t0);
                    osc.frequency.exponentialRampToValueAtTime(78, t0 + 0.075);
                    g.gain.setValueAtTime(baseGain * 0.38, t0);
                    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);
                    osc.connect(g);
                    g.connect(dest);
                    osc.start(t0);
                    osc.stop(t0 + 0.1);
                    break;
                }
                case 'hire': {
                    // 労働者増員：明るい木琴＋チャイムの3音上昇和音（C5-E5-G5-C6）
                    this.playMusicalAccent(ctx, dest, [523.25, 659.25, 783.99, 1046.5], t0, baseGain * 0.24, 0.38);
                    break;
                }
                case 'turn_yours': {
                    // 自分の手番通知：軽やかで耳障りでない2音マリンバ（G5→C6）
                    this.playMusicalAccent(ctx, dest, [783.99, 1046.5], t0, baseGain * 0.16, 0.22);
                    break;
                }
                case 'vp_gain': {
                    // 勝利点獲得：澄んだ完全五度ベル（A5→E6）
                    this.playMusicalAccent(ctx, dest, [880 * rate, 1318.5 * rate], t0, baseGain * 0.18, 0.28);
                    break;
                }
                case 'final_round': {
                    // 最終ラウンド告知：重厚な低音＋温かい5度ブラス風スウェル
                    [130.81, 196.0, 261.63, 392.0].forEach((f, i) => {
                        const osc = ctx.createOscillator();
                        const g = ctx.createGain();
                        osc.type = i === 0 ? 'sine' : 'triangle';
                        osc.frequency.setValueAtTime(f, t0);
                        g.gain.setValueAtTime(0.0001, t0);
                        g.gain.linearRampToValueAtTime(baseGain * (i === 0 ? 0.3 : 0.16), t0 + 0.08);
                        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.95);
                        osc.connect(g);
                        g.connect(dest);
                        osc.start(t0);
                        osc.stop(t0 + 1.0);
                    });
                    break;
                }
                case 'result_tick': {
                    // 結果推移カウントの控えめな木琴ティック
                    const osc = ctx.createOscillator();
                    const g = ctx.createGain();
                    osc.type = 'sine';
                    osc.frequency.setValueAtTime(587.33 * rate, t0);
                    g.gain.setValueAtTime(baseGain * 0.11, t0);
                    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.055);
                    osc.connect(g);
                    g.connect(dest);
                    osc.start(t0);
                    osc.stop(t0 + 0.065);
                    break;
                }
                case 'result_fanfare': {
                    // 最終順位確定ファンファーレ（温かく輝かしいメジャー9th解決）
                    const chord1 = [523.25, 659.25, 783.99];
                    const chord2 = [587.33, 739.99, 880.0];
                    const chord3 = [523.25, 659.25, 783.99, 987.77, 1174.66];
                    chord1.forEach(f => this.playMusicalAccent(ctx, dest, [f], t0, baseGain * 0.15, 0.22));
                    chord2.forEach(f => this.playMusicalAccent(ctx, dest, [f], t0 + 0.16, baseGain * 0.16, 0.22));
                    chord3.forEach((f, idx) => this.playMusicalAccent(ctx, dest, [f], t0 + 0.34 + idx * 0.025, baseGain * 0.18, 0.95));
                    break;
                }
                default:
                    break;
            }
        } catch {
            // ignore Web Audio failure
        }
    }

    private recordPlay(entry: SfxLogEntry) {
        if (typeof window === 'undefined') return;
        const w = window as unknown as { __neSfxLog?: SfxLogEntry[] };
        const log = w.__neSfxLog ?? (w.__neSfxLog = []);
        log.push(entry);
        if (log.length > SFX_LOG_MAX) log.splice(0, log.length - SFX_LOG_MAX);
    }

    private playFallbackBeep(ctx: AudioContext, dest: AudioNode, type: SFXType) {
        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(dest);

            let freq = 440;
            let duration = 0.1;
            switch (type) {
                case 'click': freq = 880; duration = 0.05; break;
                case 'place': freq = 330; duration = 0.15; break;
                case 'build': freq = 220; duration = 0.3; break;
                case 'payday': freq = 660; duration = 0.2; break;
                case 'win': freq = 554; duration = 0.5; break;
                case 'discard': freq = 110; duration = 0.1; break;
                case 'draw': freq = 1200; duration = 0.05; break;
                case 'coin_get': freq = 1500; duration = 0.1; break;
                case 'coin_many': freq = 1500; duration = 0.2; break;
                case 'coin_pay': freq = 1000; duration = 0.2; break;
                case 'marker': freq = 400; duration = 0.05; break;
                case 'error': freq = 150; duration = 0.3; break;
                case 'cancel': freq = 600; duration = 0.05; break;
                case 'round_start': freq = 440; duration = 0.5; break;
                case 'sell': freq = 1200; duration = 0.3; break;
                case 'debt': freq = 100; duration = 0.5; break;
                default: break;
            }
            osc.frequency.setValueAtTime(freq, ctx.currentTime);
            gain.gain.setValueAtTime(this.sfxVolume * 0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
            osc.start();
            osc.stop(ctx.currentTime + duration);
        } catch {
            // ignore
        }
    }

    /** ミュート切り替え */
    toggleMute(): boolean {
        this.isMuted = !this.isMuted;
        try { localStorage.setItem('ne_muted', String(this.isMuted)); } catch {}
        if (this.bgm) {
            const level = this.effectiveBgmVolume();
            this.attachBgmGain(this.bgm, level);
            this.setAudioLevel(this.bgm, level);
            if (!this.isMuted && this.bgm.paused && this.bgmVolume > 0 && this.unlocked) {
                this.bgm.play().catch(() => {});
            }
        }
        return this.isMuted;
    }

    /** ボリューム変更 */
    setVolumes(bgm: number, sfx: number) {
        this.bgmVolume = bgm;
        this.sfxVolume = sfx;
        try {
            localStorage.setItem('ne_bgm_vol', String(bgm));
            localStorage.setItem('ne_sfx_vol', String(sfx));
        } catch {}
        if (this.bgm) {
            const level = this.effectiveBgmVolume();
            this.attachBgmGain(this.bgm, level);
            this.setAudioLevel(this.bgm, level);
            if (!this.isMuted && bgm > 0 && this.bgm.paused && this.unlocked) {
                this.bgm.play().catch(() => {});
            }
        }
    }

    setCardSfxEnabled(enabled: boolean) {
        this.cardSfxEnabled = enabled;
        try { localStorage.setItem('ne_card_sfx', String(enabled)); } catch {}
    }

    /** 3段階の演出・CPU速度設定（標準 / 高速 / 最速） */
    setAnimSpeed(speed: AnimSpeed) {
        this.animSpeed = speed;
        this.cpuMoveDelay = animSpeedToLegacyDelay(speed);
        saveAnimSpeed(speed);
    }

    /** 既存互換：ms指定を受けつつ3段階速度へ同期 */
    setCPUMoveDelay(ms: number) {
        this.cpuMoveDelay = ms;
        this.animSpeed = delayToAnimSpeed(ms);
        try {
            localStorage.setItem('ne_cpu_delay', String(ms));
            localStorage.setItem('ne_anim_speed', this.animSpeed);
        } catch {}
    }

    getSettings() {
        return {
            isMuted: this.isMuted,
            bgmVolume: this.bgmVolume,
            sfxVolume: this.sfxVolume,
            cardSfxEnabled: this.cardSfxEnabled,
            cpuMoveDelay: this.cpuMoveDelay,
            animSpeed: this.animSpeed,
        };
    }
}

export const soundManager = new SoundManager();
