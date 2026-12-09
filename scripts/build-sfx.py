#!/usr/bin/env python3
"""効果音をまとめて作り直すスクリプト。

使い方（リポジトリのルートで）:
    python scripts/build-sfx.py

- 台帳 scripts/sfx-ledger.json を読む。
- 元素材はリポジトリの外（既定: %LOCALAPPDATA%/Temp/ne-sfx-src、環境変数 NE_SFX_SRC で変更可）に置く。
  無ければダウンロードする（効果音ラボは Referer ヘッダーが無いと 403 になるので付ける）。
- 切り出し → 前の無音を切る → 重ねる → 同じ小さな部屋の響き → 長さをそろえてフェードアウト
  → 音量をそろえる（ピーク -4dBFS 以下）→ 48kHz モノラル mp3 で public/audio/sfx/ に書き出す。
- 書き出した mp3 を測り直し、docs/sfx.md を作る。
- 長さ超過・ピークが大きすぎ/小さすぎ・中身が同じファイル、のどれかがあれば失敗にする。

必要なもの: ffmpeg / ffprobe（PATH）、Python 3 と numpy。
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
LEDGER = ROOT / "scripts" / "sfx-ledger.json"
OUT_DIR = ROOT / "public" / "audio" / "sfx"
DOC = ROOT / "docs" / "sfx.md"
SRC_DIR = Path(os.environ.get("NE_SFX_SRC") or Path(os.environ.get("LOCALAPPDATA", "/tmp")) / "Temp" / "ne-sfx-src")

SR = 48000
TARGET_LUFS = {"common": -20.0, "card": -23.0}
DEFAULT_MAX = {"common": 0.5, "card": 1.2}
PEAK_CEIL_DB = -4.0       # 書き出し前のピーク上限（mp3 で少し上がるので -3 より余裕をとる）
PEAK_FAIL_DB = -3.0       # 書き出し後にこれを超えたら失敗
PEAK_FLOOR_DB = -30.0     # これより小さいのは「ほぼ無音」とみなして失敗
MP3_PAD = 0.05            # mp3 の先頭・末尾に付く余白のぶん、中身を短めにする


# ---------------------------------------------------------------- 素材
def source_info(key: str):
    kind, ref = key.split(":", 1)
    if kind == "lab":
        cat, name = ref.split("/")
        return {
            "path": SRC_DIR / "lab" / f"{name}.mp3",
            "url": f"https://soundeffect-lab.info/sound/{cat}/mp3/{name}.mp3",
            "referer": f"https://soundeffect-lab.info/sound/{cat}/",
            "site": "効果音ラボ",
            "page": f"https://soundeffect-lab.info/sound/{cat}/",
        }
    if kind == "bbc":
        return {
            "path": SRC_DIR / "bbc" / f"{ref}.wav",
            "url": f"https://sound-effects-media.bbcrewind.co.uk/wav/{ref}.wav",
            "referer": None,
            "site": "BBC Sound Effects",
            "page": f"https://sound-effects.bbcrewind.co.uk/search?q={ref}",
        }
    raise ValueError(key)


def ensure_source(key: str) -> Path:
    info = source_info(key)
    p = info["path"]
    if p.exists() and p.stat().st_size > 0:
        return p
    p.parent.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "Mozilla/5.0"}
    if info["referer"]:
        headers["Referer"] = info["referer"]
    print(f"  download {info['url']}")
    req = urllib.request.Request(info["url"], headers=headers)
    with urllib.request.urlopen(req, timeout=60) as r:
        p.write_bytes(r.read())
    return p


def decode(path: Path, start: float, length: float, extra_filter: str | None = None) -> np.ndarray:
    af = f"aresample={SR},aformat=sample_fmts=flt:channel_layouts=mono"
    if extra_filter:
        af += "," + extra_filter
    # 余分に読み、あとで切る（ピッチ変更で長さが変わる場合もあるため）
    cmd = ["ffmpeg", "-v", "error", "-ss", f"{start:.3f}", "-t", f"{length * 1.5 + 0.2:.3f}",
           "-i", str(path), "-af", af, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def trim_lead(x: np.ndarray, rel_db: float = -40.0) -> np.ndarray:
    peak = np.abs(x).max() if len(x) else 0
    if peak <= 0:
        return x
    idx = np.nonzero(np.abs(x) > peak * 10 ** (rel_db / 20))[0]
    if len(idx) == 0:
        return x
    s = max(0, idx[0] - int(0.004 * SR))
    return x[s:]


def trim_tail(x: np.ndarray, rel_db: float = -50.0) -> np.ndarray:
    peak = np.abs(x).max() if len(x) else 0
    if peak <= 0:
        return x
    idx = np.nonzero(np.abs(x) > peak * 10 ** (rel_db / 20))[0]
    return x[: idx[-1] + 1] if len(idx) else x


# 全部の音に同じ「小さな部屋」の響きをかける（決まった乱数で毎回同じ）
_rng = np.random.default_rng(20261210)
_ir_len = int(0.16 * SR)
_t = np.arange(_ir_len) / SR
ROOM_IR = _rng.standard_normal(_ir_len) * np.exp(-_t / 0.035)
ROOM_IR[: int(0.006 * SR)] = 0  # 最初の反射まで少し空ける
ROOM_IR /= np.sqrt((ROOM_IR ** 2).sum())
ROOM_WET = 0.10


def room(x: np.ndarray) -> np.ndarray:
    wet = np.convolve(x, ROOM_IR)
    out = np.zeros(len(wet))
    out[: len(x)] += x
    return out + wet * ROOM_WET


def soft_limit(x: np.ndarray, ceil_db: float, max_reduction_db: float) -> np.ndarray:
    """ピークだけを滑らかに下げる簡単なリミッター（立ち上がり 2ms 先読み、戻り 40ms）。"""
    ceil = 10 ** (ceil_db / 20)
    floor_gain = 10 ** (-max_reduction_db / 20)
    a = np.abs(x)
    look = int(0.002 * SR)
    # 先読み: 2ms 先までの最大値
    env = np.maximum.reduce([np.concatenate([a[i:], np.zeros(i)]) for i in range(look + 1)])
    target = np.clip(ceil / np.maximum(env, 1e-9), floor_gain, 1.0)
    g = np.empty_like(target)
    rel = np.exp(-1.0 / (0.040 * SR))
    cur = 1.0
    for i, t in enumerate(target):
        cur = t if t < cur else t + (cur - t) * rel
        g[i] = cur
    return x * g


# ---------------------------------------------------------------- 測定
def loudness_lufs(x: np.ndarray) -> float:
    """短い音は LUFS が測れない（-70 になる）ので、途切れなく繰り返して 4 秒以上にしてから測る。
    つまり「鳴っている間の大きさ」を測っている。"""
    if len(x) == 0:
        return -99.0
    reps = int(np.ceil(4.0 * SR / len(x)))
    y = np.tile(x, reps).astype(np.float32)
    cmd = ["ffmpeg", "-v", "info", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
           "-af", "ebur128=framelog=quiet", "-f", "null", "-"]
    r = subprocess.run(cmd, input=y.tobytes(), capture_output=True)
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr.decode("utf-8", "replace"))
    return float(m[-1]) if m else -99.0


def peak_db(x: np.ndarray) -> float:
    p = np.abs(x).max() if len(x) else 0
    return 20 * np.log10(p) if p > 0 else -120.0


def probe_duration(p: Path) -> float:
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(p)],
                       capture_output=True, text=True, check=True)
    return float(r.stdout.strip())


def decode_file(p: Path) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


# ---------------------------------------------------------------- 1つ作る
def build_one(s: dict) -> dict:
    kind = s["kind"]
    max_len = float(s.get("maxLen", DEFAULT_MAX[kind]))

    main = decode(ensure_source(s["src"]), s["start"], s["len"], s.get("filter"))
    main = trim_lead(main)
    buf = main[: int(s["len"] * SR)].copy()

    for layer in s.get("layers", []):
        lx = trim_lead(decode(ensure_source(layer["src"]), layer["start"], layer["len"], layer.get("filter")))
        lx = lx[: int(layer["len"] * SR)] * float(layer.get("gain", 1.0))
        off = int(float(layer.get("delay", 0.0)) * SR)
        need = off + len(lx)
        if need > len(buf):
            buf = np.concatenate([buf, np.zeros(need - len(buf))])
        buf[off: off + len(lx)] += lx

    y = room(buf)
    y = trim_tail(y)
    y = y[: int((max_len - MP3_PAD) * SR)]
    # 終わりは必ずフェードアウト（切った位置で「プツッ」とならないように）
    fade = int(np.clip(0.25 * len(y) / SR, 0.02, 0.3) * SR)
    if fade > 0:
        y[-fade:] *= np.linspace(1.0, 0.0, fade) ** 2
    # 音量をそろえる
    lufs = loudness_lufs(y)
    y = y * 10 ** ((TARGET_LUFS[kind] - lufs) / 20)
    # 一瞬だけ大きい音（硬貨やノック）は、ピークだけ最大 6dB 抑えて、全体の大きさを目標に近づける
    y = soft_limit(y, PEAK_CEIL_DB, max_reduction_db=6.0)
    pk = peak_db(y)
    if pk > PEAK_CEIL_DB:
        y = y * 10 ** ((PEAK_CEIL_DB - pk) / 20)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = OUT_DIR / f"{s['name']}.mp3"
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
           "-c:a", "libmp3lame", "-b:a", "96k", "-ar", str(SR), "-ac", "1", str(out)]
    subprocess.run(cmd, input=y.astype(np.float32).tobytes(), check=True)

    # 書き出したファイルを測り直す
    dec = decode_file(out)
    return {
        "name": s["name"], "kind": kind, "label": s["label"], "max": max_len,
        "dur": probe_duration(out), "peak": peak_db(dec), "lufs": loudness_lufs(trim_tail(trim_lead(dec))),
        "md5": hashlib.md5(np.round(dec, 4).tobytes()).hexdigest(),
        "srcs": [s["src"]] + [l["src"] for l in s.get("layers", [])],
        "window": f"{s['start']:.2f}s〜 {s['len']:.2f}s",
    }


# ---------------------------------------------------------------- docs
def write_doc(ledger: dict, results: list[dict]):
    lines = []
    lines.append("# 効果音（SFX）の一覧と出典\n")
    lines.append("このファイルは `python scripts/build-sfx.py` が台帳 `scripts/sfx-ledger.json` から作ります。手で直さず、台帳を直してスクリプトを走らせてください。\n")
    lines.append("## 方針\n")
    lines.append("- 「本物のボードゲームの音」：紙のカード、木のコマ、硬貨、鐘など、机の上で実際に鳴る音を使う。")
    lines.append("- 共通の音（`public/audio/sfx/<名前>.mp3`）と、カードの系統ごとの音（`card_*.mp3`）の2種類。どのカードがどの系統かは `src/sfxMap.ts` に1か所でまとめてある。")
    lines.append("- 処理：前の無音を切る → 同じ小さな部屋の響き（全部共通）→ 長さをそろえてフェードアウト → 音量をそろえる → 48kHz モノラル mp3（96kbps）。")
    lines.append(f"- 音量の目標：共通の音 {TARGET_LUFS['common']:.0f} LUFS、カードの音 {TARGET_LUFS['card']:.0f} LUFS（少し小さめ）。ただしピークは {PEAK_CEIL_DB:.0f} dBFS で頭打ちにするので、一瞬だけの音（クリックなど）は目標より小さくなる。")
    lines.append("- 長さの上限：共通の音 0.5 秒、カードの音 1.2 秒。**例外**：ラウンド開始（1.0 秒、鈴の余韻のため）と勝利（1.2 秒、ファンファーレのため）。")
    lines.append("- LUFS の測り方：短い音は ffmpeg の測定が -70 を返してしまう（以前の `sfx_place.mp3` が -70 LUFS と出たのはこのため。実際は長さ 0.23 秒・ピーク -10.5dB で、無音ではなかった）。そこで、音を途切れなく繰り返して 4 秒以上にしてから測っている（＝鳴っている間の大きさ）。\n")
    lines.append("## 鳴らし方\n")
    lines.append("- 画面側（`src/Board.tsx`）が、ゲームの状態を前回と比べて何が起きたかを判定する（`src/sfxEvents.ts`）。ログの文字は見ない。")
    lines.append("- 労働者を置いた → `place` ＋その職場の系統の音を 0.08 秒遅らせて小さめ（0.8 倍）に重ねる。建物が増えた → `build` ＋その建物の系統の音。")
    lines.append("- お金（+10 以上は `coin_many`）、手札の増減、ラウンド、給料日、未払い、先手の移動、売却、取り消しも同じように判定する。1回の変化で鳴らす共通の音は大事な順（起きた順に近い）に3つまで、0.14 秒ずつずらす。ラウンド開始はこの数に含めず、いつも最後に鳴らす。")
    lines.append("- 給料日の音は、給料日の画面に入ったときに加えて、全員が自動で払えて画面を通らずに次のラウンドへ進んだときにも鳴らす。そのときの支払いの硬貨の音は省く（売却で入るお金も「レジ」にまとめる）。")
    lines.append("- CPU やオンラインの相手の操作は 0.6 倍の音量。同じ音は短い間隔（自分 40ms、相手 150ms、カードの音 80/300ms）では重ねない。")
    lines.append("- 置けない職場を押すと `error`（長押しで説明を見ている間は鳴らさない）。")
    lines.append("- 音量設定の画面に「カードごとの音」のオン/オフ（localStorage の `ne_card_sfx`）。")
    lines.append("- 確認用に、鳴らそうとした音を `window.__neSfxLog`（最新200件）に記録している。\n")
    lines.append("## カードの系統で判断したもの\n")
    lines.append("- 対応表は `src/sfxMap.ts`。全カード・全公共職場に系統が付いていることは `src/unit.test.ts` のテストで確かめている。")
    lines.append("- 依頼の一覧に無かったもの：消費者組合 → 商店（レジのベル）、ギルドホール → 事務所（判子）。採石場・鉱山・炭鉱 → 採掘、大工 → 建設、遺跡 → 鐘。")
    lines.append("- 判子の音は無料素材で良いものが見つからず、「小さな木箱を閉める音」を少しこもらせて紙の音を重ねたもので代用している。")
    lines.append("- 劇場・美術館は「拍手」、珈琲店・レストラン・ゲームカフェは「カップを置く音」に分けた（飲食・娯楽を2系統にしたので全15系統）。\n")
    lines.append("## 書き出したファイルの測定値\n")
    lines.append("mp3 は先頭と末尾に数十ミリ秒の余白が付くので、長さは中身より少し長く出ます（その分、中身は上限より 0.05 秒短く切っています）。\n")
    lines.append("| ファイル | 種類 | 中身 | 長さ(秒) | 上限(秒) | ピーク(dBFS) | 大きさ(LUFS) | 素材 |")
    lines.append("|---|---|---|---:|---:|---:|---:|---|")
    for r in results:
        srcs = " + ".join(f"`{x}`" for x in r["srcs"])
        lines.append(f"| `{r['name']}.mp3` | {'共通' if r['kind']=='common' else 'カード'} | {r['label']} | {r['dur']:.3f} | {r['max']:.1f} | {r['peak']:.1f} | {r['lufs']:.1f} | {srcs} |")
    lines.append("\n## 素材の出典\n")
    lines.append("元素材はリポジトリの外（`%LOCALAPPDATA%\\Temp\\ne-sfx-src\\`）に置いてあり、無ければスクリプトが自動で取ってきます。効果音ラボは Referer ヘッダーが無いと 403 を返すので、スクリプトは Referer を付けて取得します。個人用（非公開）なので権利の扱いはユーザー確認済み。\n")
    lines.append("| 台帳のキー | サイト | 元の説明 | 取得元 |")
    lines.append("|---|---|---|---|")
    used = []
    for r in results:
        for k in r["srcs"]:
            if k not in used:
                used.append(k)
    for k in used:
        info = source_info(k)
        lines.append(f"| `{k}` | {info['site']} | {ledger['sources'].get(k, '')} | {info['url']} |")
    lines.append("\n## 切り出した位置\n")
    lines.append("| ファイル | 主素材の切り出し（開始〜長さ） |")
    lines.append("|---|---|")
    for r in results:
        lines.append(f"| `{r['name']}.mp3` | {r['window']} |")
    DOC.parent.mkdir(parents=True, exist_ok=True)
    DOC.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    ledger = json.loads(LEDGER.read_text(encoding="utf-8"))
    results, errors = [], []
    for s in ledger["sounds"]:
        print(f"build {s['name']}")
        r = build_one(s)
        results.append(r)
        if r["dur"] > r["max"] + 0.005:
            errors.append(f"{r['name']}: 長さ {r['dur']:.3f}s が上限 {r['max']}s を超えた")
        if r["peak"] > PEAK_FAIL_DB:
            errors.append(f"{r['name']}: ピーク {r['peak']:.1f}dBFS が {PEAK_FAIL_DB} を超えた")
        if r["peak"] < PEAK_FLOOR_DB:
            errors.append(f"{r['name']}: ピーク {r['peak']:.1f}dBFS が小さすぎる（ほぼ無音）")
    seen = {}
    for r in results:
        if r["md5"] in seen:
            errors.append(f"{r['name']} と {seen[r['md5']]} の中身が同じ")
        seen[r["md5"]] = r["name"]
    names = {s["name"] for s in ledger["sounds"]}
    for f in OUT_DIR.glob("*.mp3"):
        if f.stem not in names:
            print(f"  (台帳に無い古いファイル: {f.name})")
    write_doc(ledger, results)
    print()
    for r in results:
        print(f"{r['name']:16s} {r['dur']:.3f}s peak {r['peak']:6.1f} lufs {r['lufs']:6.1f}")
    if errors:
        print("\n失敗:")
        for e in errors:
            print("  - " + e)
        sys.exit(1)
    print("\nOK")


if __name__ == "__main__":
    main()
