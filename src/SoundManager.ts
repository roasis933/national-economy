// ============================================================
// SoundManager.ts  –  音声管理ユーティリティ
// ============================================================
import { CARD_SFX_FAMILIES, type CardSfxFamily } from './sfxMap';

/** Viteのベースパスを取得（GitHub Pages対応） */
const BASE = import.meta.env.BASE_URL || '/';

/** 効果音の種類（共通の音）。ファイルは public/audio/sfx/<名前>.mp3 */
export type SFXType =
    'click' | 'draw' | 'discard' | 'build' | 'cancel' | 'place' | 'marker' |
    'coin_get' | 'coin_many' | 'coin_pay' | 'payday' | 'sell' | 'debt' | 'error' |
    'round_start' | 'win';

const SFX_TYPES: SFXType[] = [
    'click', 'draw', 'discard', 'build', 'cancel', 'place', 'marker',
    'coin_get', 'coin_many', 'coin_pay', 'payday', 'sell', 'debt', 'error',
    'round_start', 'win',
];

/** 鳴らせる音の名前（共通の音＋カードの系統の音 card_<系統>） */
type SoundName = SFXType | `card_${CardSfxFamily}`;

const ALL_SOUNDS: SoundName[] = [
    ...SFX_TYPES,
    ...CARD_SFX_FAMILIES.map(f => `card_${f}` as const),
];

export interface PlayOptions {
    /** 何秒後に鳴らすか（AudioContext の時刻で指定するので、ずれない） */
    delay?: number;
    /** 効果音の音量設定に掛ける倍率（CPU の手番は小さめ、など） */
    volume?: number;
    /** 同じ音をこの間隔（ミリ秒）より短く続けて鳴らさない */
    minGapMs?: number;
}

/** 確認用：実際に鳴らそうとした音の記録（最新200件）。ブラウザのテストから window.__neSfxLog で読める */
export interface SfxLogEntry { name: SoundName; at: number; delay: number; volume: number }
const SFX_LOG_MAX = 200;

/**
 * iPhone（iOS 16.4+ の Safari）で、このページの音を「環境音」として扱わせる。
 * これがないと、音を鳴らした瞬間に、ほかのアプリで聴いている曲が止まる。
 * 対応していないブラウザでは何もしない。
 */
function applyAmbientAudioSession() {
    try {
        const session = (navigator as any).audioSession;
        if (session && session.type !== 'ambient') session.type = 'ambient';
    } catch {
        // 設定できなくてもゲームは続ける
    }
}

class SoundManager {
    private bgm: HTMLAudioElement | null = null;
    /** 効果音用。HTMLAudioElement と違い、iPhone で再生のたびに音声を奪わない */
    private audioCtx: AudioContext | null = null;
    private sfxBuffers = new Map<SoundName, Promise<AudioBuffer | null>>();
    /** 同じ音を短時間に何度も鳴らさないための、最後に鳴らした時刻 */
    private lastPlayed = new Map<SoundName, number>();
    private cardSfxEnabled: boolean = true;
    private sfxVolume: number = 0.5;
    private bgmVolume: number = 0.12;
    private cpuMoveDelay: number = 500; // デフォルト 0.5秒
    private isMuted: boolean = false;

    constructor() {
        // LocalStorageから設定をロード
        const trackId = localStorage.getItem('ne_bgm_track');
        const trackIndex = this.bgmTracks.findIndex(t => t.id === trackId);
        if (trackIndex >= 0) this.currentBgmIndex = trackIndex;
        const savedMute = localStorage.getItem('ne_muted');
        if (savedMute !== null) this.isMuted = savedMute === 'true';

        const savedSfxVol = localStorage.getItem('ne_sfx_vol');
        if (savedSfxVol !== null) this.sfxVolume = parseFloat(savedSfxVol);

        const savedBgmVol = localStorage.getItem('ne_bgm_vol');
        if (savedBgmVol !== null) this.bgmVolume = parseFloat(savedBgmVol);

        const savedCardSfx = localStorage.getItem('ne_card_sfx');
        if (savedCardSfx !== null) this.cardSfxEnabled = savedCardSfx === 'true';

        const savedCpuDelay = localStorage.getItem('ne_cpu_delay');
        if (savedCpuDelay !== null) this.cpuMoveDelay = parseInt(savedCpuDelay);

        applyAmbientAudioSession();
        // iPhone では、音の再生を始められるのは画面に触れた直後だけ。
        // 最初のタッチで効果音の準備を始め、止まった音声（電話の着信後など）も再開する。
        if (typeof window !== 'undefined') {
            window.addEventListener('pointerdown', () => this.unlockAudio(), { capture: true });
        }
    }

    /** 効果音用の AudioContext を用意し、止まっていれば再開する */
    public unlockAudio(): AudioContext | null {
        applyAmbientAudioSession();
        if (!this.audioCtx) {
            const Ctor = window.AudioContext || (window as any).webkitAudioContext;
            if (!Ctor) return null;
            try {
                this.audioCtx = new Ctor();
            } catch {
                return null;
            }
            ALL_SOUNDS.forEach(name => this.loadSFX(name));
        }
        if (this.audioCtx.state !== 'running') {
            this.audioCtx.resume().catch(() => { /* 次のタッチで再試行 */ });
        }
        return this.audioCtx;
    }

    /** 効果音ファイルを一度だけ読み込み、使い回す */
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

    /** BGMトラック定義 */
    public readonly bgmTracks = [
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

    private currentBgmIndex: number = 0; // Default to relax

    /** BGM変更時のコールバック（UIの曲名表示更新用） */
    private onTrackChangeCallbacks: ((index: number) => void)[] = [];

    /** BGM変更通知の登録 */
    onTrackChange(cb: (index: number) => void) {
        this.onTrackChangeCallbacks.push(cb);
        return () => {
            this.onTrackChangeCallbacks = this.onTrackChangeCallbacks.filter(c => c !== cb);
        };
    }

    /** トラック変更を通知 */
    private notifyTrackChange(index: number) {
        this.onTrackChangeCallbacks.forEach(cb => cb(index));
    }

    /** ポケモンBGMかどうか判定 */
    private isPokemonTrack(index: number): boolean {
        return this.bgmTracks[index]?.id.startsWith('pkmn_') ?? false;
    }

    /** 同じカテゴリの次のトラックインデックスを取得 */
    private getNextTrackInCategory(currentIndex: number): number {
        const currentTrack = this.bgmTracks[currentIndex];
        if (!currentTrack) return currentIndex;

        const category = currentTrack.category;
        // 同カテゴリのトラックのインデックスを収集
        const categoryIndices = this.bgmTracks
            .map((t, i) => ({ track: t, index: i }))
            .filter(item => item.track.category === category)
            .map(item => item.index);

        // 現在位置の次を探す。最後なら先頭に戻る
        const pos = categoryIndices.indexOf(currentIndex);
        const nextPos = (pos + 1) % categoryIndices.length;
        return categoryIndices[nextPos];
    }

    /** BGMの再生開始 */
    playBGM(index?: number) {
        if (index !== undefined) {
            this.currentBgmIndex = index;
        }

        const track = this.bgmTracks[this.currentBgmIndex];
        const src = track.src;

        if (this.bgm) {
            // 同じ曲なら再開しない（ループ継続）
            if (this.bgm.src.endsWith(src) && !this.bgm.paused) return;
            this.bgm.pause();
        }

        const isPokemon = this.isPokemonTrack(this.currentBgmIndex);

        this.bgm = new Audio(src);
        // オリジナルBGM: ループ再生 / ポケモンBGM: 曲終了で次曲へ
        this.bgm.loop = !isPokemon;

        if (isPokemon) {
            // ポケモン曲が終わったら同カテゴリの次の曲へ自動遷移
            this.bgm.addEventListener('ended', () => {
                const nextIndex = this.getNextTrackInCategory(this.currentBgmIndex);
                this.currentBgmIndex = nextIndex;
                this.notifyTrackChange(nextIndex);
                this.playBGM(nextIndex);
            });
        }

        // 音量が0のときはplayしない（ブラウザポリシー対策）
        if (!this.isMuted && this.bgmVolume > 0) {
            this.bgm.volume = this.bgmVolume;
            this.bgm.play().catch(e => console.log('BGM autoplay blocked:', e));
        }
    }

    /** ランダムにBGMを再生 */
    playRandomBGM() {
        const idx = Math.floor(Math.random() * this.bgmTracks.length);
        this.playBGM(idx);
        return idx;
    }

    /** 現在のBGMインデックスを取得 */
    getCurrentBGMIndex() {
        return this.currentBgmIndex;
    }

    /** 効果音の再生 */
    playSFX(type: SFXType, options?: PlayOptions) {
        this.play(type, options);
    }

    /** カードの系統ごとの音。設定で「カードごとの音」がオフなら鳴らさない */
    playCardSFX(family: CardSfxFamily, options?: PlayOptions) {
        if (!this.cardSfxEnabled) return;
        this.play(`card_${family}`, options);
    }

    private play(name: SoundName, options: PlayOptions = {}) {
        const delay = Math.max(0, options.delay ?? 0);
        const volume = Math.max(0, options.volume ?? 1);
        // 間引き：同じ音が短い間隔で重なると、音が割れたようにうるさくなる
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + delay * 1000;
        const minGap = options.minGapMs ?? 40;
        const last = this.lastPlayed.get(name);
        if (last !== undefined && now - last < minGap) return;
        this.lastPlayed.set(name, now);
        this.recordPlay({ name, at: Math.round(now), delay, volume });

        if (this.isMuted || this.sfxVolume <= 0) return;

        const ctx = this.unlockAudio();
        if (!ctx) return; // Web Audio が無い環境では鳴らさない（音声を奪わないことを優先）

        this.loadSFX(name).then(buffer => {
            if (this.isMuted) return;
            if (!buffer) {
                if (!name.startsWith('card_')) this.playFallbackBeep(ctx, name as SFXType);
                return;
            }
            const source = ctx.createBufferSource();
            const gain = ctx.createGain();
            source.buffer = buffer;
            gain.gain.value = this.sfxVolume * volume;
            source.connect(gain);
            gain.connect(ctx.destination);
            source.start(ctx.currentTime + delay);
        });
    }

    private recordPlay(entry: SfxLogEntry) {
        if (typeof window === 'undefined') return;
        const w = window as unknown as { __neSfxLog?: SfxLogEntry[] };
        const log = w.__neSfxLog ?? (w.__neSfxLog = []);
        log.push(entry);
        if (log.length > SFX_LOG_MAX) log.splice(0, log.length - SFX_LOG_MAX);
    }

    /** 音声ファイルがない場合の仮の音（Web Audio API） */
    private playFallbackBeep(ctx: AudioContext, type: SFXType) {
        try {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.connect(gain);
            gain.connect(ctx.destination);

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
            }

            osc.frequency.setValueAtTime(freq, ctx.currentTime);
            gain.gain.setValueAtTime(this.sfxVolume * 0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);

            osc.start();
            osc.stop(ctx.currentTime + duration);
        } catch (e) {
            // AudioContextも使えない場合は諦める
        }
    }

    /** ミュート切り替え */
    toggleMute(): boolean {
        this.isMuted = !this.isMuted;
        localStorage.setItem('ne_muted', String(this.isMuted));

        if (this.bgm) {
            this.bgm.volume = this.isMuted ? 0 : this.bgmVolume;
        }
        return this.isMuted;
    }

    /** ボリューム変更 */
    setVolumes(bgm: number, sfx: number) {
        this.bgmVolume = bgm;
        this.sfxVolume = sfx;
        localStorage.setItem('ne_bgm_vol', String(bgm));
        localStorage.setItem('ne_sfx_vol', String(sfx));

        if (this.bgm) {
            this.bgm.volume = this.isMuted ? 0 : this.bgmVolume;
        }
    }

    /** 「カードごとの音」のオン/オフ */
    setCardSfxEnabled(enabled: boolean) {
        this.cardSfxEnabled = enabled;
        localStorage.setItem('ne_card_sfx', String(enabled));
    }

    /** CPU思考遅延の設定 */
    setCPUMoveDelay(ms: number) {
        this.cpuMoveDelay = ms;
        localStorage.setItem('ne_cpu_delay', String(ms));
    }

    getSettings() {
        return {
            isMuted: this.isMuted,
            bgmVolume: this.bgmVolume,
            sfxVolume: this.sfxVolume,
            cardSfxEnabled: this.cardSfxEnabled,
            cpuMoveDelay: this.cpuMoveDelay
        };
    }
}

export const soundManager = new SoundManager();
