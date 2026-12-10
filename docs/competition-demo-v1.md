# AES 競技デモ v1

同じ段階ゴールに届く手順を、最短手数と実験モデルの観測値の両方から比べる約 3 分のデモです。事前に `/demo` を開けば、アカウントも物理キューブも不要です。探索時間は端末によって変わります。

| 時間 | 画面と操作 | 説明すること |
| --- | --- | --- |
| 0:00–0:25 | `/` の「研究と検証結果」から `/research` を開く。 | 同じキューブ変換でも、どの指や手首を使い、どこで持ち替えるかは実行経路で変わる。到達条件・最短証明、正規の DomainDemandV1、実験的な実行観測は三つの別の結果。 |
| 0:25–1:30 | `/demo` で Beyond shortest を開いて Search。「Proven shortest」を読み、非支配の長い候補が見つかれば選ぶ。「次へ →」で再生し、保存して Open in Library を開く。上部の Demo で戻る。 | 過去の AES-07A 検証では 6 ターンの証明と、Legacy の Grip 参考推定値が 1.400 の 7 ターン候補 `R U' R' U' R U2 R'` を確認した。手数とモデル値で異なる選択肢が残りうる。 |
| 1:30–2:05 | Human execution を開いて Search。候補の実行トレースを展開し、R/L があれば手首の駆動を示す。 | Ruwix の右手首の記述と、特定の持ち方を引き継げるかというモデルの仮定、資料にない動作後の接触位置を区別する。 |
| 2:05–2:35 | Roux LSE を開いて Search。M の候補を再生する。時間があれば Demo に戻り ZZ EOCross を探索する。 | 固定空間の LSE ではセンターも物理的に移動・復元する。ZZ EOCross は全エッジの向きと D クロスを同時に揃える段階ゴール。 |
| 2:35–3:00 | `/research/benchmarks#verification` を開き、独立検証と限界を示す。 | 構成した局面での再生検証、観測された支配判定の一致、未確定ケースを説明する。 |

## 例の識別子と過去の確認事項

下表の選択候補は **AES-07B のブラウザ自動計測**が記録した一回の観測です。計測対象は AES-07A の `fc85fd7310ab9994e019ef32f5fba31de35213f8`。成果物は `c2bba6d04a4d1bb08ff5aa36bb20537d578973e9` です。デモは毎回、現在の Solver で検索します。

| 例の識別子 | AES-07B で選択・再生・保存した手順 | 確認ポイント |
| --- | --- | --- |
| `beyond-shortest-v1` | `F' U2 L' U2 L F` | CFOP F2L、比較用 Legacy、追加 +2。上の 7 ターン候補は別途 AES-07A で確認。 |
| `human-execution-v1` | `F' U' F U' F' U2 F` | CFOP OLL、v2.1。R/L を含む別候補があれば手首経路を確認できる。 |
| `roux-lse-v1` | `M2 U' M'` | 固定空間でセンターが `FRDBLU` から `URFDLB` に戻ることを AES-07A で確認。 |
| `zz-eocross-v1` | `R' F'` | 固定空間の ZZ EOCross。 |

時間上限に達したら、その状態を結果欄で示します。証明が無ければ「現時点」の候補として説明します。長い非支配候補が保持されなければ、現在の結果で再生・保存を続け、以前の観測はベンチマーク資料から出典付きで紹介します。候補が無ければ、短い例の Roux LSE または ZZ EOCross に移ります。

[例の仕様](https://github.com/Waraku1/speedcubing-evaluator/blob/fc85fd7310ab9994e019ef32f5fba31de35213f8/docs/product-experience-v1.md) · [6 ターン証明と 7 ターン候補を確認したブラウザテスト](https://github.com/Waraku1/speedcubing-evaluator/blob/fc85fd7310ab9994e019ef32f5fba31de35213f8/tests/e2e/product-experience.e2e.ts) · [AES-07B の自動操作記録](https://github.com/Waraku1/speedcubing-evaluator/blob/c2bba6d04a4d1bb08ff5aa36bb20537d578973e9/benchmark/aes-v1/results/browser.json)

## 技術と根拠

指定した段階ゴールに対する IDA* 探索は、緩和した部分問題の距離表を下限に使います。候補の物理表記は別の実装で再生し、ゴール到達を確かめます。手数と実験的な実行観測を同じ開始状態・ゴール・許可手・モデルの中で比較できるため、最短解に加え、保持集合における別の選択肢も提示できます。v2.1 は手の抽象状態と技法の互換性を使って、持ち替えを含む複数の経路を探索します。指導資料による記述とモデル仮定はトレース内で区別されます。

- **記録から言えること**。凍結した 288 ケースの観測範囲で、Standard は 274 件、Deep は 278 件で検証済み候補を返しました。保持集合の支配判定に不一致は観測されず、6,258 候補の独立再生で無効は 0 件でした。対応する 72 ケースの追加手数 +2 では、長い非支配候補が Legacy で 18 件、v2.1 で 16 件に見つかりました。
- **調べていないこと**。探索全体のパレート完全性、現実の競技者への一般化、実行時間や負担の予測精度、実機カメラ、人を対象としたユーザビリティはこの測定の範囲外です。浅い独立探索のうち 11 件は距離未確定です。
- **AI 支援の範囲**。Codex を実装・説明・テスト作成に使いました。デモで示す研究上の数値は凍結済みの記録と検証手順に基づきます。ソース・データ・設定の識別子を照合して集計を再生成できることが、AI の説明とは独立した根拠になります。

リポジトリのルートで `python scripts/generate-research-evidence.py` を実行して静的集計を生成し、`python scripts/generate-research-evidence.py --check` で追跡済みの集計とバイト単位で照合できます。探索の再実行は不要です。GitHub の生データは下記の固定コミットで参照できます。

[凍結プロトコル](https://github.com/Waraku1/speedcubing-evaluator/blob/c2bba6d04a4d1bb08ff5aa36bb20537d578973e9/docs/benchmark-protocol-v1.md) · [凍結結果](https://github.com/Waraku1/speedcubing-evaluator/blob/c2bba6d04a4d1bb08ff5aa36bb20537d578973e9/docs/benchmark-results-v1.md)

## Chromium スクリーンショット

AES-07C の Webpack ビルドを使用しました。デスクトップは 1440 × 900、モバイルは 390 × 844 です。

[研究概要](research-presentation/screenshots/research-desktop.png) · [ベンチマーク](research-presentation/screenshots/benchmarks-desktop.png) · [モデル比較のモバイル表示](research-presentation/screenshots/benchmarks-mobile.png) · [ガイド付きデモ](research-presentation/screenshots/demo-desktop.png)
