// スマホ横向きの画面で使う、製品の雰囲気に合わせた小さな絵（人形・機械人形・硬貨・シャベル・勝利点カード）。
// 画像ファイルを使わず SVG で描くので、どの大きさでもにじまない。

export const SEAT_COLORS = ['#2F62B0', '#3E8E4A', '#E0B23A', '#7A4FA0'];

export function seatColor(pid: number | string): string {
    return SEAT_COLORS[Number(pid)] ?? '#A39C90';
}

/** 労働者の人形（ヘルメット・作業着） */
export function Meeple({ color, size = 16, dim = false }: { color: string; size?: number; dim?: boolean }) {
    return (
        <svg className="ph-meeple" width={size} height={Math.round(size * 1.2)} viewBox="0 0 20 24" aria-hidden="true" style={dim ? { opacity: 0.25 } : undefined}>
            <path fill={color} d="M3 23.4 V17.6 Q3 14.7 6 14.2 L8.1 13.9 Q5.9 12.7 5.8 10.7 H4.7 Q4.2 10.7 4.3 10.1 L4.5 9.2 Q4.9 3 10 3 Q15.1 3 15.5 9.2 L15.7 10.1 Q15.8 10.7 15.3 10.7 H14.2 Q14.1 12.7 11.9 13.9 L14 14.2 Q17 14.7 17 17.6 V23.4 Z" />
            <path fill="#fff" d="M6.3 6.4 Q10 4.6 13.7 6.4 L13.5 8.1 Q10 6.8 6.5 8.1 Z" />
            <path fill="#fff" d="M5.2 23.4 V16.9 L8 15.9 L10 19.6 L12 15.9 L14.8 16.9 V23.4 Z" />
        </svg>
    );
}

/** 機械人形（黒い四角のコマ） */
export function Robot({ size = 16, dim = false }: { size?: number; dim?: boolean }) {
    return (
        <svg className="ph-meeple" width={size} height={Math.round(size * 1.2)} viewBox="0 0 20 24" aria-hidden="true" style={dim ? { opacity: 0.25 } : undefined}>
            <rect x="2.5" y="4" width="15" height="19" rx="2.5" fill="#22211e" stroke="#8a857a" strokeWidth=".9" />
            <circle cx="7.2" cy="10" r="1.9" fill="#fff" />
            <circle cx="12.8" cy="10" r="1.9" fill="#fff" />
            <text x="10" y="20.3" fontSize="6" textAnchor="middle" fill="#fff" fontWeight="700">01</text>
        </svg>
    );
}

/** 1ドル硬貨 */
export function Coin({ size = 16 }: { size?: number }) {
    return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="11" fill="#efede7" stroke="#b7b3a8" strokeWidth="1.2" />
            <circle cx="12" cy="12" r="8" fill="none" stroke="#b7b3a8" strokeWidth=".7" />
            <text x="12" y="16.2" fontSize="11" textAnchor="middle" fill="#3b3a34" fontFamily="'Noto Serif JP', serif" fontWeight="900">1</text>
        </svg>
    );
}

/** スタートプレイヤーマーカー（木のシャベル） */
export function Shovel({ size = 20 }: { size?: number }) {
    return (
        <svg className="ph-shovel" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="スタートプレイヤー">
            <g fill="#D9AE62" stroke="#9c7536" strokeWidth="1.2" strokeLinejoin="round">
                <path d="M26.5 4.5 L35.5 13.5 L33 16 L30.6 13.6 L21.6 22.6 L17.4 18.4 L26.4 9.4 L24 7 Z" />
                <path d="M18.6 16.8 L23.2 21.4 Q24.6 22.8 23.2 24.2 L14.6 32.8 Q11 36.4 6.6 33.4 Q3.6 29 7.2 25.4 L15.8 16.8 Q17.2 15.4 18.6 16.8 Z" />
            </g>
        </svg>
    );
}

/** 勝利点カードの印（金の縁のカードに星） */
export function VpCard({ size = 14 }: { size?: number }) {
    return (
        <svg width={Math.round(size * 0.66)} height={size} viewBox="0 0 20 30" aria-hidden="true">
            <rect x=".8" y=".8" width="18.4" height="28.4" rx="2" fill="#1c1a16" stroke="#D9B95C" strokeWidth="1.4" />
            <rect x="3.4" y="3.4" width="13.2" height="23.2" rx="1" fill="none" stroke="#D9B95C" strokeWidth=".6" />
            <path d="M10 9 L11.6 13.2 L16 13.4 L12.5 16.1 L13.7 20.4 L10 17.9 L6.3 20.4 L7.5 16.1 L4 13.4 L8.4 13.2 Z" fill="#D9B95C" />
        </svg>
    );
}

/** 未払い賃金カードの印（朱の縁のカード） */
export function DebtCard({ size = 14 }: { size?: number }) {
    return (
        <svg width={Math.round(size * 0.66)} height={size} viewBox="0 0 20 30" aria-hidden="true">
            <rect x=".8" y=".8" width="18.4" height="28.4" rx="2" fill="#2a1512" stroke="#C8402F" strokeWidth="1.4" />
            <rect x="3.4" y="3.4" width="13.2" height="23.2" rx="1" fill="none" stroke="#C8402F" strokeWidth=".6" />
            <text x="10" y="19" fontSize="10" textAnchor="middle" fill="#E26A55" fontFamily="'Noto Serif JP', serif" fontWeight="900">−</text>
        </svg>
    );
}

/** 手札の枚数の印 */
export function HandIcon({ size = 11 }: { size?: number }) {
    return (
        <svg width={Math.round(size * 0.82)} height={size} viewBox="0 0 9 11" aria-hidden="true">
            <rect x=".5" y="1.5" width="6" height="9" rx="1" fill="none" stroke="currentColor" />
            <rect x="2.5" y=".5" width="6" height="9" rx="1" fill="#2a2e33" stroke="currentColor" />
        </svg>
    );
}

/** 「使用中」の朱の角印 */
export function Hanko() {
    return <span className="ph-hanko" aria-label="使用中">使用中</span>;
}
