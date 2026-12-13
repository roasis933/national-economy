# Web 版と研究側（glory-rl）の違いの一覧

2026-12-12 時点。比べた相手：
- 研究側：`glory-rl/vendor/game.ts` など（作業ツリーにある r4 適用済みのもの。上流 431c0ed に engine.patch を当てたもの）
- Web 版：`src/game.ts` など
- 比べ方：`diff -w --strip-trailing-cr`

**決まり**：Web 版で研究側と違う挙動にするとき（バグを見つけて直す場合も含む）は、その場で研究側の本流に知らせる。Web 版だけ直して終わりにしない。

## A. 取り込みスクリプト `scripts/import-learned-search.mjs` での置き換え

ブラウザの中の先読みエンジン `src/learnedSearchEngine.mjs` は、研究側の `083665e`（r3）から、このスクリプトで作っている。

| # | 場所 | 何を変えたか | 理由 | 研究側にも直すべきか |
|---|---|---|---|---|
| A1 | import-learned-search.mjs:27 ／ environment.ts | boardgame.io の読み込み先を、`vendor/node_modules/...` から `boardgame.io/core` に変更 | ブラウザ向けに組み立てるため | いいえ（Web の都合） |
| A2 | import-learned-search.mjs:32–37 ／ vendor/game.ts（`confirmDiscard`）、environment.ts（合法手の絞り込み） | モダニズム建設の払い方（消費財を2枚分）の判定を、払う内容の説明文に「モダニズム」の文字があるかから、「モダニズム建設の職場で建てているか」に変更 | 研究側 r3 は、モダニズム建設という建物そのものを大工などで建てるときにも、消費財を2枚分に数えていた | **はい。r4（6fc7a44）で研究側も直した**。研究版を r4 以降に上げれば、この置き換えは要らなくなる |
| A3 | import-learned-search.mjs:42–52 ／ environment.ts（`Match.step`） | `replayAcceptedMove()` を追加。`step` の中身を `commitMove()` に切り出す | 人間が打った手を、合法手の番号ではなく手そのもので再現するため | いいえ（Web の都合） |
| A4 | import-learned-search.mjs:55–57 ／ policy.ts | 重みの読み込みを、`Buffer` から `atob` と `DataView` に変更 | ブラウザに `Buffer` が無いため | いいえ |
| A5 | import-learned-search.mjs:58–60 ／ search_pool.ts | 並列ロールアウトを、使えない旨のスタブに差し替え | ブラウザでは Worker 1本で動かすため | いいえ |
| A6 | import-learned-search.mjs:8 | 研究側のリビジョンを `083665e`（r3）に固定 | 一致確認を済ませた版に固定するため | 研究側の r4 に合わせて上げる必要あり（下の「残っている作業」） |

## B. ゲームの処理 `src/game.ts` と研究側 `vendor/game.ts` の挙動の違い

行番号は、Web 版 ／ 研究側の順。

| # | 場所 | 違い | 理由 | 研究側にも直すべきか |
|---|---|---|---|---|
| B1 | 28–40, 1150–1152 ／ 1186–1211, 1412 | モダニズム建設の払い方の判定（A2 と同じ） | 上と同じ | はい（r4 で対応済み） |
| B2 | 1565 ／ 1635（`selectDesignOfficeCard`） | 設計事務所で選ばなかったカード：Web 版は `discardCard`（消費財は捨て札に入れない）。研究側は全部を `G.discard` に直接入れる | r2 以降は、山札が足りないと消費財を引くので、設計事務所でめくったカードに消費財が混ざりうる。研究側では、その消費財が捨て札に入り、のちに山札へ混ざって建物のように引かれる | **はい。研究側のバグと判定され、r4 で修正済み（研究側 bc34483、回帰テストあり）** |
| B3 | 1514–1515 ／ 1584–1585（取り消し、設計事務所） | Web 版は、めくった建物を元の順に山札へ戻し、消費財は戻さない。研究側は、めくった順のまま全部を積む（山札の上下の順が逆になる。消費財も山札に入る） | Web 版は人が取り消せるため | 研究側の合法手には取り消しが無いので、今は起きない（本流は記録のみ） |
| B4 | 12–25, 87–107, 957–959 ／ 1, 13, 50–61 | 乱数とカードの通し番号を、研究側の `runtime` から `G.dealRuntime` に持たせる形に変更 | Web 版の対局で同じ配牌を再現するため（同じ乱数の式） | いいえ。一致確認（`test:learned`）で同じ配牌になることを確かめている |
| B5 | 106–128 ／ 73–118（`drawCards`） | 研究側の r1 の分岐（捨てたばかりのカードを混ぜない）を消し、r2 の挙動だけにした | Web 版は r2 以降だけで遊ぶ | いいえ |
| B6 | 149–158, 322–354 ほか ／ 139–185, 347–380 | `isR2`/`isR3`/`isR4` の分岐を消し、r3 の挙動に固定した。機械人形は労働者の上限と賃金に数えない、カフェは自分の最後の1人なら $10、遺物・機械人形の建物には置けない、など | Web 版はルールの版を1つにした | いいえ（中身は研究側の r3／r4 と同じ） |
| B7 | 558–559 ／ 584 | 終局の順位で、同点なら開始プレイヤーに近い方を上にする（Web 版は `calculateScores` で処理。研究側は environment.ts:511 で処理） | 画面に順位を出すため | いいえ（結果は同じ） |
| B8 | 1053–1057, 2006–2023 ／ 918, 1989, 2091–2113 | 建てたときの効果を `buildCard()` にまとめた。機械人形のコマは `takeMechanicalDoll()` で取る（取ったことを `dollTaken` に残す） | 整理のため | いいえ（挙動は r3 と同じ。1053 の分岐は、置けない建物なので通らない） |
| B9 | 1689–1690 ／ 1760–1775 | 給料日の売却の確定条件を `getPaydaySale()` にまとめた | 画面と同じ判定を使うため | いいえ（同じ条件） |
| B10 | 578 ほか ／ 603 ほか | ログの文字化け（「賌金」、精算のログ）を直した | 表示のため | 対応しない（本流の判断。挙動には関係しない） |

## C. カードの定義

- `cards.ts`、`base_cards.ts`：違いなし。
- `glory_cards.ts`：遺物・ゲームカフェ・機械人形の**説明文だけ**を、r3 のルールに合わせて書き換えた。数値は同じ。
- `types.ts`：Web 版は `dealRuntime`、`learnedMatch`、`BuildingSlot.dollTaken` を足した。研究側は `discardState.modernism`（r4）を足した。

## D. Web 版だけのもの（研究側には関係しない）

- 古い CPU（`src/bots.ts`）は Web 版の独自実装。2026-12-12 に、モダニズム建設の払い方の判定を、説明文の文字から `usesModernismPayment()` に直した（研究側は c2ec7f0 で同じ趣旨の修正）。
- 観測と合法手（`src/learnedObservation.ts`）は Web 版の独自実装。研究側との一致は `npm run test:learned` で確かめている（2330手、6フェーズ）。

## 研究側の差分テスト（関門）

研究側の `tools/engine_diff.mjs`（e56c91d）が、Web 版の `src/game.ts`・`learnedMatch.ts`・`learnedObservation.ts` を esbuild で直接読み込み、同じ手の列で1手ごとに状態・合法手・観測・乱数を比べている（r4 で300局・94,704手が一致）。

- `game.ts`、`types.ts`、`cards.ts`・`base_cards.ts`・`glory_cards.ts`、`learnedObservation.ts`、`learnedMatch.ts`、`learnedPolicy.ts` のどれかを変えると、研究側の r4 の学習・評価は、差分テストを走らせ直すまで止まる（ハッシュで判定）。変えたら、その場で本流に知らせる。
- `createLearnedGame` と `learnedFrame` の呼び出しの形（引数と戻り値）を変えるときは、**事前に**本流に知らせる。

## 残っている作業

1. 取り込みを研究側の r4 に上げる（A6）。そのとき A2 の置き換えを外し、ログの `ruleset` を r4 にする（`modelRuleset` は r3 のまま）。r4 には B2 の修正も入っている。
2. r4 のモデルを配備するとき（研究側 P9-5 の後）：差分テストに合格したソースから、探索バンドル（`src/learnedSearchEngine.mjs`）とモデルの JSON を作って固定する。配備の前に、そのハッシュを研究側の `runs/engine-diff/r4.json` と照合する。今は、探索バンドルが 083665e（r3 まで）由来で、`scripts/export-learned-policy.py` は r4 を受け付けず、`.github/workflows/deploy.yml` も合格記録を見ていない（研究側の Codex レビューの指摘、2026-12-12）。
