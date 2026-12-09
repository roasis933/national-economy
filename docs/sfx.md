# 効果音（SFX）の一覧と出典

このファイルは `python scripts/build-sfx.py` が台帳 `scripts/sfx-ledger.json` から作ります。手で直さず、台帳を直してスクリプトを走らせてください。

## 方針

- 「本物のボードゲームの音」：紙のカード、木のコマ、硬貨、鐘など、机の上で実際に鳴る音を使う。
- 共通の音（`public/audio/sfx/<名前>.mp3`）と、カードの系統ごとの音（`card_*.mp3`）の2種類。どのカードがどの系統かは `src/sfxMap.ts` に1か所でまとめてある。
- 処理：前の無音を切る → 同じ小さな部屋の響き（全部共通）→ 長さをそろえてフェードアウト → 音量をそろえる → 48kHz モノラル mp3（96kbps）。
- 音量の目標：共通の音 -20 LUFS、カードの音 -23 LUFS（少し小さめ）。ただしピークは -4 dBFS で頭打ちにするので、一瞬だけの音（クリックなど）は目標より小さくなる。
- 長さの上限：共通の音 0.5 秒、カードの音 1.2 秒。**例外**：ラウンド開始（1.0 秒、鈴の余韻のため）と勝利（1.2 秒、ファンファーレのため）。
- LUFS の測り方：短い音は ffmpeg の測定が -70 を返してしまう（以前の `sfx_place.mp3` が -70 LUFS と出たのはこのため。実際は長さ 0.23 秒・ピーク -10.5dB で、無音ではなかった）。そこで、音を途切れなく繰り返して 4 秒以上にしてから測っている（＝鳴っている間の大きさ）。

## 鳴らし方

- 画面側（`src/Board.tsx`）が、ゲームの状態を前回と比べて何が起きたかを判定する（`src/sfxEvents.ts`）。ログの文字は見ない。
- 労働者を置いた → `place` ＋その職場の系統の音を 0.08 秒遅らせて小さめ（0.8 倍）に重ねる。建物が増えた → `build` ＋その建物の系統の音。
- お金（+10 以上は `coin_many`）、手札の増減、ラウンド、給料日、未払い、先手の移動、売却、取り消しも同じように判定する。1回の変化で鳴らす共通の音は大事な順（起きた順に近い）に3つまで、0.14 秒ずつずらす。ラウンド開始はこの数に含めず、いつも最後に鳴らす。
- 給料日の音は、給料日の画面に入ったときに加えて、全員が自動で払えて画面を通らずに次のラウンドへ進んだときにも鳴らす。そのときの支払いの硬貨の音は省く（売却で入るお金も「レジ」にまとめる）。
- CPU やオンラインの相手の操作は 0.6 倍の音量。同じ音は短い間隔（自分 40ms、相手 150ms、カードの音 80/300ms）では重ねない。
- 置けない職場を押すと `error`（長押しで説明を見ている間は鳴らさない）。
- 音量設定の画面に「カードごとの音」のオン/オフ（localStorage の `ne_card_sfx`）。
- 確認用に、鳴らそうとした音を `window.__neSfxLog`（最新200件）に記録している。

## カードの系統で判断したもの

- 対応表は `src/sfxMap.ts`。全カード・全公共職場に系統が付いていることは `src/unit.test.ts` のテストで確かめている。
- 依頼の一覧に無かったもの：消費者組合 → 商店（レジのベル）、ギルドホール → 事務所（判子）。採石場・鉱山・炭鉱 → 採掘、大工 → 建設、遺跡 → 鐘。
- 判子の音は無料素材で良いものが見つからず、「小さな木箱を閉める音」を少しこもらせて紙の音を重ねたもので代用している。
- 劇場・美術館は「拍手」、珈琲店・レストラン・ゲームカフェは「カップを置く音」に分けた（飲食・娯楽を2系統にしたので全15系統）。

## 書き出したファイルの測定値

mp3 は先頭と末尾に数十ミリ秒の余白が付くので、長さは中身より少し長く出ます（その分、中身は上限より 0.05 秒短く切っています）。

| ファイル | 種類 | 中身 | 長さ(秒) | 上限(秒) | ピーク(dBFS) | 大きさ(LUFS) | 素材 |
|---|---|---|---:|---:|---:|---:|---|
| `click.mp3` | 共通 | ボタン（紙を指で弾く） | 0.206 | 0.5 | -3.3 | -21.2 | `lab:various/card-turn-over1` |
| `draw.mp3` | 共通 | カードを引く（擦れる音） | 0.450 | 0.5 | -3.7 | -20.3 | `lab:various/card-pick1` |
| `discard.mp3` | 共通 | カードを捨てる（置く） | 0.400 | 0.5 | -4.5 | -25.7 | `lab:various/card-hand-out1` |
| `build.mp3` | 共通 | 建物カードを場に出す | 0.160 | 0.5 | -5.1 | -21.8 | `lab:various/card-put1` |
| `cancel.mp3` | 共通 | キャンセル（紙を戻す） | 0.314 | 0.5 | -4.5 | -25.6 | `lab:various/page1` |
| `place.mp3` | 共通 | 労働者を置く（木のコマ） | 0.123 | 0.5 | -4.9 | -22.0 | `lab:various/japanese-chess-piece1` |
| `marker.mp3` | 共通 | 先手マーカー（木の駒） | 0.450 | 0.5 | -5.4 | -20.0 | `lab:various/stick-fall1` |
| `coin_get.mp3` | 共通 | お金を得る（硬貨1枚） | 0.450 | 0.5 | -12.4 | -20.2 | `lab:various/coin-toss1` |
| `coin_many.mp3` | 共通 | まとまったお金を得る（数枚） | 0.450 | 0.5 | -4.2 | -24.0 | `lab:various/money-drop1` |
| `coin_pay.mp3` | 共通 | お金を払う | 0.450 | 0.5 | -8.7 | -20.4 | `lab:various/money-drop2` |
| `payday.mp3` | 共通 | 給料日（硬貨を数える） | 0.450 | 0.5 | -4.6 | -20.0 | `lab:various/money1` |
| `sell.mp3` | 共通 | 建物を売る（レジ） | 0.450 | 0.5 | -8.5 | -20.2 | `lab:various/clearing1` |
| `debt.mp3` | 共通 | 未払い（低く鈍い音） | 0.355 | 0.5 | -4.4 | -20.2 | `lab:various/firewood-put1` |
| `error.mp3` | 共通 | エラー（くぐもった木のノック） | 0.282 | 0.5 | -4.4 | -23.3 | `lab:various/door-wood-knock1` |
| `round_start.mp3` | 共通 | ラウンド開始（カードをめくる＋鈴） | 0.950 | 1.0 | -3.8 | -21.1 | `lab:various/card-turn-over1` + `lab:various/bell1` |
| `win.mp3` | 共通 | 勝利（短いファンファーレ） | 1.150 | 1.2 | -7.6 | -20.3 | `lab:anime/trumpet1` |
| `card_build.mp3` | カード | 建設系（金づち） | 1.097 | 1.2 | -4.3 | -23.5 | `lab:various/wood-nail1` |
| `card_factory.mp3` | カード | 工場系（機械が打つ音＋蒸気） | 1.150 | 1.2 | -5.7 | -23.2 | `bbc:07024054` + `lab:machine/train-steam1` |
| `card_mine.mp3` | カード | 採掘系（つるはし） | 0.799 | 1.2 | -3.6 | -23.1 | `lab:various/pick-axe1` |
| `card_school.mp3` | カード | 学校系（チャイム） | 1.150 | 1.2 | -16.6 | -23.4 | `lab:anime/school-chime1` |
| `card_shop.mp3` | カード | 商店系（レジのベル） | 1.016 | 1.2 | -6.1 | -23.2 | `bbc:07005178` |
| `card_cafe.mp3` | カード | 飲食系（カップを置く） | 0.379 | 1.2 | -4.8 | -22.6 | `lab:various/saucer-caffee-place1` |
| `card_theater.mp3` | カード | 娯楽・文化系（拍手） | 1.150 | 1.2 | -6.0 | -23.4 | `lab:various/hall-clapping-hands1` |
| `card_farm.mp3` | カード | 農業系（ニワトリ） | 1.095 | 1.2 | -10.7 | -23.1 | `lab:animal/chicken-cry1` |
| `card_fire.mp3` | カード | 焼畑（火をつける） | 1.074 | 1.2 | -4.0 | -23.2 | `lab:various/match1` |
| `card_office.mp3` | カード | 事務所系（判子の代用：木箱を閉める音＋紙） | 0.424 | 1.2 | -4.5 | -23.8 | `lab:various/smalll-wooden-box-close1` + `lab:various/card-put1` |
| `card_house.mp3` | カード | 住宅系（扉） | 0.556 | 1.2 | -6.0 | -22.6 | `lab:various/door-close1` |
| `card_rail.mp3` | カード | 鉄道（汽笛） | 1.150 | 1.2 | -10.2 | -23.4 | `lab:machine/locomotive-whistle1` |
| `card_monument.mp3` | カード | 遺跡・記念系（鐘の響き） | 1.150 | 1.2 | -10.0 | -23.3 | `lab:anime/church-bell1` |
| `card_automaton.mp3` | カード | 機械人形（ぜんまい） | 1.052 | 1.2 | -4.4 | -24.6 | `bbc:07005116` |
| `card_crowd.mp3` | カード | 労働組合・革命広場（群衆） | 1.150 | 1.2 | -11.2 | -23.4 | `bbc:07017033` |

## 素材の出典

元素材はリポジトリの外（`%LOCALAPPDATA%\Temp\ne-sfx-src\`）に置いてあり、無ければスクリプトが自動で取ってきます。効果音ラボは Referer ヘッダーが無いと 403 を返すので、スクリプトは Referer を付けて取得します。個人用（非公開）なので権利の扱いはユーザー確認済み。

| 台帳のキー | サイト | 元の説明 | 取得元 |
|---|---|---|---|
| `lab:various/card-turn-over1` | 効果音ラボ | カードをめくる | https://soundeffect-lab.info/sound/various/mp3/card-turn-over1.mp3 |
| `lab:various/card-pick1` | 効果音ラボ | 相手の手札を抜き取る | https://soundeffect-lab.info/sound/various/mp3/card-pick1.mp3 |
| `lab:various/card-hand-out1` | 効果音ラボ | カードを配る | https://soundeffect-lab.info/sound/various/mp3/card-hand-out1.mp3 |
| `lab:various/card-put1` | 効果音ラボ | カードを台の上に出す | https://soundeffect-lab.info/sound/various/mp3/card-put1.mp3 |
| `lab:various/page1` | 効果音ラボ | ページをめくる1 | https://soundeffect-lab.info/sound/various/mp3/page1.mp3 |
| `lab:various/japanese-chess-piece1` | 効果音ラボ | 将棋の駒を打つ | https://soundeffect-lab.info/sound/various/mp3/japanese-chess-piece1.mp3 |
| `lab:various/stick-fall1` | 効果音ラボ | 木の棒を落とす | https://soundeffect-lab.info/sound/various/mp3/stick-fall1.mp3 |
| `lab:various/coin-toss1` | 効果音ラボ | コイントス | https://soundeffect-lab.info/sound/various/mp3/coin-toss1.mp3 |
| `lab:various/money-drop1` | 効果音ラボ | お金を落とす1 | https://soundeffect-lab.info/sound/various/mp3/money-drop1.mp3 |
| `lab:various/money-drop2` | 効果音ラボ | お金を落とす2 | https://soundeffect-lab.info/sound/various/mp3/money-drop2.mp3 |
| `lab:various/money1` | 効果音ラボ | お金がジャラジャラ | https://soundeffect-lab.info/sound/various/mp3/money1.mp3 |
| `lab:various/clearing1` | 効果音ラボ | レジスターで精算 | https://soundeffect-lab.info/sound/various/mp3/clearing1.mp3 |
| `lab:various/firewood-put1` | 効果音ラボ | マキをドサッと置く1 | https://soundeffect-lab.info/sound/various/mp3/firewood-put1.mp3 |
| `lab:various/door-wood-knock1` | 効果音ラボ | 木のドアをノック1 | https://soundeffect-lab.info/sound/various/mp3/door-wood-knock1.mp3 |
| `lab:various/bell1` | 効果音ラボ | 鈴が鳴る | https://soundeffect-lab.info/sound/various/mp3/bell1.mp3 |
| `lab:anime/trumpet1` | 効果音ラボ | ラッパのファンファーレ | https://soundeffect-lab.info/sound/anime/mp3/trumpet1.mp3 |
| `lab:various/wood-nail1` | 効果音ラボ | 木材に釘を打つ | https://soundeffect-lab.info/sound/various/mp3/wood-nail1.mp3 |
| `bbc:07024054` | BBC Sound Effects | Factories: Power hammer | https://sound-effects-media.bbcrewind.co.uk/wav/07024054.wav |
| `lab:machine/train-steam1` | 効果音ラボ | 電車蒸気噴出 | https://soundeffect-lab.info/sound/machine/mp3/train-steam1.mp3 |
| `lab:various/pick-axe1` | 効果音ラボ | つるはしで掘る1 | https://soundeffect-lab.info/sound/various/mp3/pick-axe1.mp3 |
| `lab:anime/school-chime1` | 効果音ラボ | 学校のチャイム | https://soundeffect-lab.info/sound/anime/mp3/school-chime1.mp3 |
| `bbc:07005178` | BBC Sound Effects | Cash register, bell, change given and coins put in drawer, closed | https://sound-effects-media.bbcrewind.co.uk/wav/07005178.wav |
| `lab:various/saucer-caffee-place1` | 効果音ラボ | ソーサーにコーヒーカップを置く | https://soundeffect-lab.info/sound/various/mp3/saucer-caffee-place1.mp3 |
| `lab:various/hall-clapping-hands1` | 効果音ラボ | 小さなホールでの拍手1 | https://soundeffect-lab.info/sound/various/mp3/hall-clapping-hands1.mp3 |
| `lab:animal/chicken-cry1` | 効果音ラボ | ニワトリの鳴き声1 | https://soundeffect-lab.info/sound/animal/mp3/chicken-cry1.mp3 |
| `lab:various/match1` | 効果音ラボ | マッチで火をつける | https://soundeffect-lab.info/sound/various/mp3/match1.mp3 |
| `lab:various/smalll-wooden-box-close1` | 効果音ラボ | 小さな木箱を閉める | https://soundeffect-lab.info/sound/various/mp3/smalll-wooden-box-close1.mp3 |
| `lab:various/door-close1` | 効果音ラボ | ドアを閉める1 | https://soundeffect-lab.info/sound/various/mp3/door-close1.mp3 |
| `lab:machine/locomotive-whistle1` | 効果音ラボ | 蒸気機関車の汽笛1 | https://soundeffect-lab.info/sound/machine/mp3/locomotive-whistle1.mp3 |
| `lab:anime/church-bell1` | 効果音ラボ | 教会の鐘1 | https://soundeffect-lab.info/sound/anime/mp3/church-bell1.mp3 |
| `bbc:07005116` | BBC Sound Effects | Clockwork mechanism. (Specially created effect) | https://sound-effects-media.bbcrewind.co.uk/wav/07005116.wav |
| `bbc:07017033` | BBC Sound Effects | Crowd at protest meeting saying 'Aye'. (6000 people, recorded outdoors in England.) | https://sound-effects-media.bbcrewind.co.uk/wav/07017033.wav |

## 切り出した位置

| ファイル | 主素材の切り出し（開始〜長さ） |
|---|---|
| `click.mp3` | 0.08s〜 0.12s |
| `draw.mp3` | 0.25s〜 0.45s |
| `discard.mp3` | 1.30s〜 0.40s |
| `build.mp3` | 0.00s〜 0.45s |
| `cancel.mp3` | 0.50s〜 0.38s |
| `place.mp3` | 0.00s〜 0.25s |
| `marker.mp3` | 0.00s〜 0.45s |
| `coin_get.mp3` | 0.00s〜 0.45s |
| `coin_many.mp3` | 0.00s〜 0.50s |
| `coin_pay.mp3` | 0.10s〜 0.45s |
| `payday.mp3` | 0.30s〜 0.50s |
| `sell.mp3` | 0.00s〜 0.50s |
| `debt.mp3` | 0.25s〜 0.50s |
| `error.mp3` | 0.20s〜 0.35s |
| `round_start.mp3` | 0.00s〜 0.40s |
| `win.mp3` | 0.00s〜 1.20s |
| `card_build.mp3` | 0.00s〜 1.00s |
| `card_factory.mp3` | 12.75s〜 1.00s |
| `card_mine.mp3` | 0.00s〜 0.80s |
| `card_school.mp3` | 0.00s〜 1.20s |
| `card_shop.mp3` | 0.30s〜 1.00s |
| `card_cafe.mp3` | 0.00s〜 0.44s |
| `card_theater.mp3` | 0.75s〜 1.20s |
| `card_farm.mp3` | 0.00s〜 1.00s |
| `card_fire.mp3` | 0.00s〜 1.00s |
| `card_office.mp3` | 0.00s〜 0.35s |
| `card_house.mp3` | 0.00s〜 0.60s |
| `card_rail.mp3` | 0.00s〜 1.20s |
| `card_monument.mp3` | 0.00s〜 1.20s |
| `card_automaton.mp3` | 0.95s〜 1.00s |
| `card_crowd.mp3` | 0.35s〜 1.20s |
