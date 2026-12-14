import React, { useState } from 'react';
import { soundManager } from './SoundManager';
import { ANIM_SPEED_LABELS, type AnimSpeed } from './board/speedConfig';

const SPEED_ORDER: AnimSpeed[] = ['standard', 'fast', 'fastest'];

export function CPUSettings({ onClose }: { onClose: () => void }) {
    const [speed, setSpeed] = useState<AnimSpeed>(soundManager.getSettings().animSpeed);

    const handleClose = () => {
        soundManager.setAnimSpeed(speed);
        soundManager.playSFX('click');
        onClose();
    };

    return (
        <div className="modal-overlay animate-fade-in" style={{ zIndex: 9999 }}>
            <div className="modal-content animate-slide-up" style={{ width: 328, padding: 22, textAlign: 'center' }}>
                <h3 style={{ margin: '0 0 16px', color: 'var(--gold)', fontSize: '18px' }}>演出・CPUの速度</h3>

                <div
                    role="group"
                    aria-label="演出・CPUの速度"
                    style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                        gap: 8,
                        marginBottom: 14,
                    }}
                >
                    {SPEED_ORDER.map(sp => {
                        const active = speed === sp;
                        return (
                            <button
                                key={sp}
                                type="button"
                                aria-pressed={active}
                                onClick={() => {
                                    setSpeed(sp);
                                    soundManager.playSFX('click');
                                }}
                                style={{
                                    minHeight: 44,
                                    borderRadius: 10,
                                    border: active ? '2px solid var(--gold, #5eead4)' : '1px solid rgba(255,255,255,0.18)',
                                    background: active ? 'rgba(94, 234, 212, 0.16)' : 'rgba(255,255,255,0.05)',
                                    color: '#f2f7f7',
                                    fontWeight: active ? 700 : 500,
                                    fontSize: 14,
                                    cursor: 'pointer',
                                }}
                            >
                                {ANIM_SPEED_LABELS[sp].label}
                            </button>
                        );
                    })}
                </div>

                <p style={{ margin: '0 0 18px', fontSize: 13, color: 'var(--text-dim, #9ab8be)', lineHeight: 1.5, textAlign: 'left' }}>
                    {ANIM_SPEED_LABELS[speed].desc}
                    <br />
                    ※ AIの強さや探索条件には影響しません。
                </p>

                <button onClick={handleClose} className="btn-ghost" style={{ width: '100%', minHeight: 44 }}>
                    保存して閉じる
                </button>
            </div>
        </div>
    );
}
