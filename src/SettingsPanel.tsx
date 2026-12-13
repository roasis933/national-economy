// 設定パネル：タイトルの歯車と対戦中のメニューの両方から開く、ひとつの設定画面。
// 開閉の状態は呼び出し側（MainMenuScreen / Board）が持つ。App に状態を置くと対戦クライアントが作り直されて対戦が消えるため。
import { useEffect, useState } from 'react';
import { soundManager } from './SoundManager';
import './settingsPanel.css';

type Tab = 'sound' | 'other';

export interface SettingsThemeOption {
    value: string;
    label: string;
}

export function SettingsPanel({ onClose, theme, themeOptions, onThemeChange, titleStyle, onTitleStyleChange }: {
    onClose: () => void;
    /** 盤面テーマ（タイトルから開いたときだけ渡す。対戦中に変えると対戦が初期化されるため） */
    theme?: string;
    themeOptions?: SettingsThemeOption[];
    onThemeChange?: (value: string) => void;
    titleStyle?: string;
    onTitleStyleChange?: (value: string) => void;
}) {
    const [tab, setTab] = useState<Tab>('sound');
    const [settings, setSettings] = useState(soundManager.getSettings());
    const refresh = () => setSettings(soundManager.getSettings());
    const click = () => soundManager.playSFX('click');

    const close = () => { click(); onClose(); };
    useEffect(() => {
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
        window.addEventListener('keydown', escape);
        return () => window.removeEventListener('keydown', escape);
    }, [onClose]);

    return (
        <div className="ne-settings-backdrop" onClick={onClose}>
            <div className="ne-settings" role="dialog" aria-modal="true" aria-label="設定" onClick={e => e.stopPropagation()}>
                <header className="ne-settings-head">
                    <h2>設定</h2>
                    <div className="ne-settings-tabs" role="tablist">
                        {([['sound', '音'], ['other', 'その他']] as const).map(([id, label]) => (
                            <button key={id} type="button" role="tab" aria-selected={tab === id}
                                onClick={() => { click(); setTab(id); }}>{label}</button>
                        ))}
                    </div>
                    <button type="button" className="ne-settings-close" onClick={close} autoFocus>閉じる</button>
                </header>

                <div className="ne-settings-body">
                    {tab === 'sound' && (
                        <>
                            <div className="ne-settings-row">
                                <span>音を出す</span>
                                <button type="button" className="ne-switch" aria-pressed={!settings.isMuted}
                                    onClick={() => { soundManager.toggleMute(); refresh(); click(); }}>
                                    {settings.isMuted ? 'オフ' : 'オン'}
                                </button>
                            </div>
                            <label className="ne-settings-row">
                                <span>BGM</span>
                                <input type="range" min="0" max="1" step="0.01" value={settings.bgmVolume} disabled={settings.isMuted}
                                    onChange={e => { soundManager.setVolumes(parseFloat(e.target.value), settings.sfxVolume); refresh(); }} />
                                <output>{Math.round(settings.bgmVolume * 100)}</output>
                            </label>
                            <label className="ne-settings-row">
                                <span>効果音</span>
                                <input type="range" min="0" max="1" step="0.01" value={settings.sfxVolume} disabled={settings.isMuted}
                                    onChange={e => { soundManager.setVolumes(settings.bgmVolume, parseFloat(e.target.value)); refresh(); }}
                                    onPointerUp={click} />
                                <output>{Math.round(settings.sfxVolume * 100)}</output>
                            </label>
                            <div className="ne-settings-row">
                                <span>カードごとの音<small>建物ごとに金づち・汽笛などを重ねる</small></span>
                                <button type="button" className="ne-switch" data-testid="card-sfx-toggle" aria-pressed={settings.cardSfxEnabled}
                                    disabled={settings.isMuted}
                                    onClick={() => { soundManager.setCardSfxEnabled(!settings.cardSfxEnabled); refresh(); click(); }}>
                                    {settings.cardSfxEnabled ? 'オン' : 'オフ'}
                                </button>
                            </div>
                            <div className="ne-settings-group">
                                <span className="ne-settings-label">BGM の曲（{soundManager.bgmTracks.length}曲）</span>
                                <div className="ne-track-list">
                                    {soundManager.bgmTracks.map((track, idx) => {
                                        const active = soundManager.getCurrentBGMIndex() === idx;
                                        return (
                                            <button key={track.id} type="button" className="ne-track" aria-pressed={active}
                                                onClick={() => { soundManager.playBGM(idx); refresh(); }}>
                                                <span className="ne-track-name">{track.name}</span>
                                                <span className="ne-track-cat">{active ? '再生中' : track.category}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </>
                    )}

                    {tab === 'other' && (
                        <>
                            {onTitleStyleChange && (
                                <div className="ne-settings-group">
                                    <span className="ne-settings-label">タイトル画面</span>
                                    <div className="ne-chip-row">
                                        {[['1', '人形'], ['2', '街'], ['3', '壁'], ['4', '時代'], ['random', 'おまかせ']].map(([value, label]) => (
                                            <button key={value} type="button" className="ne-chip" aria-pressed={titleStyle === value}
                                                onClick={() => { click(); onTitleStyleChange(value); }}>{label}</button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {themeOptions && onThemeChange && (
                                <div className="ne-settings-group ne-settings-theme">
                                    <span className="ne-settings-label">盤面テーマ</span>
                                    <div className="ne-chip-row">
                                        {themeOptions.map(opt => (
                                            <button key={opt.value} type="button" className="ne-chip" aria-pressed={theme === opt.value}
                                                onClick={() => { click(); onThemeChange(opt.value); }}>{opt.label}</button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            <div className="ne-settings-group">
                                <span className="ne-settings-label">画面を広く使うには</span>
                                <p className="ne-settings-note">
                                    iPhone では、Safari の共有ボタンから「ホーム画面に追加」を選び、ホーム画面のアイコンから開くと、アドレスバーのない全画面で遊べます。
                                </p>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
