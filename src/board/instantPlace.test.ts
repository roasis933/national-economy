import { describe, expect, it } from 'vitest';
import { INSTANT_PLACE_STORAGE_KEY, readInstantPlace, writeInstantPlace } from './instantPlace';

const memoryStorage = () => {
    const map = new Map<string, string>();
    return {
        map,
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => { map.set(k, v); },
    };
};

describe('即配置スイッチの保存', () => {
    it('何も保存されていなければオフ（既定）', () => {
        expect(readInstantPlace(memoryStorage())).toBe(false);
    });

    it('オンにして保存すると、次に読んだときもオン。オフに戻せる', () => {
        const s = memoryStorage();
        writeInstantPlace(true, s);
        expect(s.map.get(INSTANT_PLACE_STORAGE_KEY)).toBe('1');
        expect(readInstantPlace(s)).toBe(true);
        writeInstantPlace(false, s);
        expect(readInstantPlace(s)).toBe(false);
    });

    it('不正な値はオフとして扱う', () => {
        const s = memoryStorage();
        for (const v of ['true', 'on', '', '0', 'yes']) {
            s.map.set(INSTANT_PLACE_STORAGE_KEY, v);
            expect(readInstantPlace(s)).toBe(false);
        }
    });

    it('読み書きで例外が出る環境でもオフとして動き、例外を外に出さない', () => {
        const broken = {
            getItem: () => { throw new Error('SecurityError'); },
            setItem: () => { throw new Error('QuotaExceededError'); },
        };
        expect(readInstantPlace(broken)).toBe(false);
        expect(() => writeInstantPlace(true, broken)).not.toThrow();
        expect(readInstantPlace(null)).toBe(false);
    });
});
