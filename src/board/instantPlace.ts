// 盤面の「即配置」設定（スマホの盤面右上のスイッチ）。
// オフ（既定）：職場をタップすると説明を出し、「ここに置く」で配置する。
// オン：これまでどおり、1タップで確認なしに配置する。
// 保存先は localStorage。読めない・書けない環境（プライベートモード等）ではオフとして扱う。

export const INSTANT_PLACE_STORAGE_KEY = 'ne_instant_place';

export function readInstantPlace(storage?: Pick<Storage, 'getItem'> | null): boolean {
    try {
        const s = storage === undefined ? globalThis.localStorage : storage;
        return s?.getItem(INSTANT_PLACE_STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

export function writeInstantPlace(on: boolean, storage?: Pick<Storage, 'setItem'> | null): void {
    try {
        const s = storage === undefined ? globalThis.localStorage : storage;
        s?.setItem(INSTANT_PLACE_STORAGE_KEY, on ? '1' : '0');
    } catch {
        // 保存できなくても、この対局のあいだは画面上の切り替えが効く
    }
}
