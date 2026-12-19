import { Meeple, SEAT_COLORS } from './phone/PhoneIcons';
import { useEffect, useRef, useState } from 'react';
import type { ThemeName } from './App';
import { SettingsPanel } from './SettingsPanel';
import { IconGear } from './components/Icons';
import { soundManager } from './SoundManager';
import './home.css';

/** テーマ表示情報 */
const THEME_LABELS: Record<ThemeName, string> = {
    paper: '紙版', default: '標準', steampunk: 'スチームパンク', japanese: '和風', watercolor: '水彩',
};
const THEME_ORDER: ThemeName[] = ['paper', 'default', 'steampunk', 'japanese', 'watercolor'];

export function MainMenuScreen({ onTutorial, onLocal, onOnline, onRules, onGallery, theme, onThemeChange }: {
    onTutorial: () => void;
    onLocal: () => void;
    onOnline: () => void;
    onRules: () => void;
    onGallery: () => void;
    theme: ThemeName;
    onThemeChange: (theme: ThemeName) => void;
}) {
    // 設定の開閉はこの画面の中だけで持つ（App に置くと対戦クライアントが作り直される）
    const [showSettings, setShowSettings] = useState(false);

    const [titleStyle, setTitleStyle] = useState(() => {
        try {
            const saved = localStorage.getItem('ne-title-style');
            return ['1', '2', '3', '4', 'random'].includes(saved ?? '') ? saved! : '4';
        } catch { return '4'; }
    });
    const [randomTitle, setRandomTitle] = useState(() => String(1 + Math.floor(Math.random() * 4)));
    const frameRef = useRef<HTMLIFrameElement>(null);
    const selectedTitle = titleStyle === 'random' ? randomTitle : titleStyle;
    const open = (screen: () => void) => {
        soundManager.playSFX('click');
        screen();
    };
    useEffect(() => {
        soundManager.setScene('home');
    }, []);

    useEffect(() => {
        const media = matchMedia('(prefers-reduced-motion: reduce)');
        const frame = frameRef.current;
        const pause = () => frame?.contentWindow?.postMessage({
            type:'national-economy-title-pause', paused:showSettings || media.matches || document.hidden
        }, location.origin);
        pause();
        frame?.addEventListener('load',pause);
        media.addEventListener('change',pause);
        document.addEventListener('visibilitychange',pause);
        return () => {
            frame?.removeEventListener('load',pause);
            media.removeEventListener('change',pause);
            document.removeEventListener('visibilitychange',pause);
        };
    }, [showSettings,selectedTitle]);
    const base = import.meta.env.BASE_URL;
    return (
        <main className="ne-home" onPointerDownCapture={()=>soundManager.unlockAudio()} onKeyDownCapture={()=>soundManager.unlockAudio()}>
          <div className="home-wrap">
            <header><h1>ナショナルエコノミー</h1>
              <button type="button" aria-label="設定" onClick={()=>open(()=>setShowSettings(true))}><IconGear size={25}/></button>
            </header>
            <nav aria-label="メインメニュー">
              <button className="home-local" data-go="ローカル対戦" onClick={()=>open(onLocal)}>
                <span className="home-scene" aria-hidden="true">
                    <iframe ref={frameRef} key={selectedTitle} title="タイトル画面" inert tabIndex={-1}
                        src={base+'title/t'+selectedTitle+'.html'} />
                </span>
                <span>ローカル対戦 <i/></span>
              </button>
              <button className="home-online" data-go="オンライン対戦" onClick={()=>open(onOnline)}>
                <span className="home-group" aria-hidden="true">{SEAT_COLORS.map(color=><Meeple key={color} color={color} size={28}/>)}</span>
                オンライン対戦 <i/>
              </button>
              <button data-go="カード一覧" onClick={()=>open(onGallery)}>
                <span className="home-fan">{['brewery','amusement_park','botanical_garden'].map(id=>
                  <img key={id} alt="" src={base+'cards/paper_png/mecenat/'+id+'.png'}/>)}</span>
                カード一覧
              </button>
              <button data-go="遊び方" onClick={()=>open(onRules)}>
                <span className="home-book"><img alt="" src={base+'rules/manual_03.jpg'}/></span>遊び方
              </button>
              <button className="home-guide home-tutorial" data-go="チュートリアル" onClick={()=>open(onTutorial)}>
                <span className="home-guide-copy">
                  <span className="home-guide-badge">入門</span>
                  <span className="home-guide-title">チュートリアル</span>
                  <span className="home-guide-sub">実践で学ぶ</span>
                </span>
                <i/>
              </button>
              <a className="home-guide" data-go="AI攻略ガイド" href={base+'guide.html'} onClick={()=>soundManager.playSFX('click')}>
                <span className="home-guide-copy">
                  <span className="home-guide-badge">AI実証</span>
                  <span className="home-guide-title">攻略ガイド</span>
                  <span className="home-guide-sub">メセナ・グローリー</span>
                </span>
                <i/>
              </a>
            </nav>
          </div>
            {showSettings && (
                <SettingsPanel
                    onClose={() => setShowSettings(false)}
                    theme={theme}
                    themeOptions={THEME_ORDER.map(value => ({ value, label: THEME_LABELS[value] }))}
                    onThemeChange={value => onThemeChange(value as ThemeName)}
                    titleStyle={titleStyle}
                    onTitleStyleChange={value => {
                        if (value === 'random') setRandomTitle(String(1 + Math.floor(Math.random() * 4)));
                        setTitleStyle(value);
                        try { localStorage.setItem('ne-title-style', value); } catch { /* 保存できない場合はこの画面だけで保持する */ }
                    }}
                />
            )}
        </main>
    );
}

