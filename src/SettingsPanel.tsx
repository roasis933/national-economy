// 設定パネル：タイトルの歯車と対戦中のメニューの両方から開く、ひとつの設定画面。
// 開閉の状態は呼び出し側（MainMenuScreen / Board）が持つ。App に状態を置くと対戦クライアントが作り直されて対戦が消えるため。
import {useState} from 'react';
import { MatchReference } from './Reference';
import type {GalleryEdition} from './CardGallery';
import {Sheet} from './Desk';
import {soundManager} from './SoundManager';
import { ANIM_SPEED_LABELS, type AnimSpeed } from './board/speedConfig';
import { getHapticsEnabled, isHapticsSupported, setHapticsEnabled, triggerHaptic } from './board/haptics';
import './settingsPanel.css';

const scenes = [['1','人形'],['2','街'],['3','壁'],['4','時代'],['random','おまかせ']];
const speedOrder: AnimSpeed[] = ['standard', 'fast', 'fastest'];

export interface SettingsThemeOption {
    value: string;
    label: string;
}

export function SettingsPanel({ edition, onClose, theme, themeOptions, onThemeChange, titleStyle, onTitleStyleChange }: {
    onClose: () => void;
    edition?: GalleryEdition;
    /** 盤面テーマ（タイトルから開いたときだけ渡す。対戦中に変えると対戦が初期化されるため） */
    theme?: string;
    themeOptions?: SettingsThemeOption[];
    onThemeChange?: (value: string) => void;
    titleStyle?: string;
    onTitleStyleChange?: (value: string) => void;
}) {
    const [reference,setReference] = useState<'guide'|'gallery'|null>(null);
    const [picker,setPicker] = useState<'music'|'theme'|null>(null);
    const [settings, setSettings] = useState(soundManager.getSettings());
    const [haptics, setHaptics] = useState(getHapticsEnabled());
    const refresh = () => setSettings(soundManager.getSettings());
    const click = () => soundManager.playSFX('click');

    const close = () => { click(); onClose(); };
    const trackIndex = soundManager.getCurrentBGMIndex();
    const hapticsSupported = isHapticsSupported();

    return <Sheet title="設定" onClose={close}>
      <div className="ne-settings-body">
        {edition && <>
          <button className="desk-row" onClick={()=>setReference('gallery')}>カード一覧<span aria-hidden="true">›</span></button>
          <button className="desk-row" onClick={()=>setReference('guide')}>遊び方<span aria-hidden="true">›</span></button>
          {reference && <MatchReference kind={reference} edition={edition} onClose={()=>setReference(null)}/>}
        </>}
        <h3>サウンド</h3>
        <div className="ne-settings-row">
            <span>音を出す</span>
            <button type="button" className="ne-switch" aria-label="音を出す" aria-pressed={!settings.isMuted}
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
            <button type="button" className="ne-switch" aria-label="カードごとの音" data-testid="card-sfx-toggle" aria-pressed={settings.cardSfxEnabled}
                disabled={settings.isMuted}
                onClick={() => { soundManager.setCardSfxEnabled(!settings.cardSfxEnabled); refresh(); click(); }}>
                {settings.cardSfxEnabled ? 'オン' : 'オフ'}
            </button>
        </div>

        <button className="desk-row" onClick={()=>setPicker('music')}>BGMの曲<span>{soundManager.bgmTracks[trackIndex]?.name ?? '選択'}  ›</span></button>

        <h3>操作・演出</h3>
        <div className="ne-settings-stack">
            <div className="ne-settings-stack-head">
                <span>演出・CPUの速度</span>
                <small>{ANIM_SPEED_LABELS[settings.animSpeed].desc}</small>
            </div>
            <div className="ne-speed-seg" role="group" aria-label="演出・CPUの速度">
                {speedOrder.map(sp => (
                    <button
                        key={sp}
                        type="button"
                        aria-pressed={settings.animSpeed === sp}
                        onClick={() => {
                            soundManager.setAnimSpeed(sp);
                            refresh();
                            click();
                            triggerHaptic('select');
                        }}
                    >
                        {ANIM_SPEED_LABELS[sp].label}
                    </button>
                ))}
            </div>
        </div>
        <div className="ne-settings-row">
            <span>振動フィードバック<small>{hapticsSupported ? '配置や建設に合わせて軽く振動' : 'この端末・ブラウザでは非対応'}</small></span>
            <button type="button" className="ne-switch" aria-label="振動フィードバック" aria-pressed={haptics && hapticsSupported}
                disabled={!hapticsSupported}
                onClick={() => {
                    const next = !haptics;
                    setHaptics(next);
                    setHapticsEnabled(next);
                    click();
                    if (next) triggerHaptic('select');
                }}>
                {haptics && hapticsSupported ? 'オン' : 'オフ'}
            </button>
        </div>

        {(onTitleStyleChange || onThemeChange) && <h3>表示</h3>}
        {onTitleStyleChange && <>
          <h4>ホームの演出</h4>
          <div className="scene-choices">
            {scenes.map(([id,label])=><button key={id} aria-pressed={titleStyle===id}
              onClick={()=>{click();onTitleStyleChange(id)}}>
              {id==='random'? <strong>?</strong>:<img src={import.meta.env.BASE_URL+'title/preview-'+id+'.png'} alt=""/>}
              {label}
            </button>)}
          </div>
        </>}
        {themeOptions && onThemeChange && <button className="desk-row" onClick={()=>setPicker('theme')}>盤面テーマ（PC）<span>{themeOptions.find(t=>t.value===theme)?.label}  ›</span></button>}
      </div>
      {picker==='music' && <Sheet title="BGMの曲" onClose={()=>setPicker(null)}>
        {soundManager.bgmTracks.map((track,i)=><button key={track.id} className="desk-row ne-choice"
          aria-pressed={trackIndex===i} onClick={()=>{soundManager.playBGM(i);localStorage.setItem('ne_bgm_track',track.id);refresh()}}>
          {track.name}<small>{trackIndex===i?'選択中':track.category}</small></button>)}
      </Sheet>}
      {picker==='theme' && <Sheet title="盤面テーマ" onClose={()=>setPicker(null)}>
        {themeOptions?.map(opt=><button className="desk-row ne-choice" key={opt.value} aria-pressed={theme===opt.value}
          onClick={()=>{click();onThemeChange?.(opt.value);setPicker(null)}}>{opt.label}<small>{theme===opt.value?'選択中':''}</small></button>)}
      </Sheet>}
    </Sheet>;
}
