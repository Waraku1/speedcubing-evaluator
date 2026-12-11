import Link from "next/link";
import { ResearchPage } from "../../components/research/ResearchPage";
import styles from "../../components/research/research.module.css";
import { INSTRUCTIONAL_SOURCES } from "../../lib/experimental-execution/v2/evidence";
import { WRIST_EVIDENCE } from "../../lib/experimental-execution/v2_1/evidence";
import { benchmarkLinks } from "../../lib/research/evidence-links";

export const dynamic = "force-dynamic";

export const metadata = { title: "研究概要 | AES", description: "AES の段階別探索、数学的検証、実験的な手順比較の仕組み。" };

const instructional = [
  ["CubeVoyage · 基本の持ち方と回し方", INSTRUCTIONAL_SOURCES["CV-BASIC"].url],
  ["CubeVoyage · 高度な指使い", INSTRUCTIONAL_SOURCES["CV-ADVANCED"].url],
  ["J Perm · Finger Tricks", INSTRUCTIONAL_SOURCES["JPERM-FINGERTRICKS"].url],
  ["Ruwix · Finger Tricks", WRIST_EVIDENCE.ruwixRight.url],
  ["Speedsolving Wiki · Finger tricks", WRIST_EVIDENCE.wikiWrist.url],
] as const;

export default function Research() {
  return <ResearchPage path="/research">
    <section className={styles.hero} aria-labelledby="research-title">
      <div>
        <h1 id="research-title">最短手順の先を探す</h1>
        <p>キューブを同じゴールへ導く手順は複数あります。AES は手数を証明できる範囲を示し、指や手首でどう回すかという別の観点からも候補を比較します。</p>
        <div className={styles.actions}>
          <Link href="/demo" className={styles.primaryAction}>ガイド付きデモを始める</Link>
          <Link href="/research/benchmarks" className={styles.secondaryAction}>ベンチマークを見る</Link>
        </div>
      </div>
      <ol className={styles.heroPanel} aria-label="Solver の処理">
        <li><strong>1. 段階ゴールを探索</strong><span>手法・座標・許可手を指定して候補を探す</span></li>
        <li><strong>2. 独立した再生で検証</strong><span>物理表記から手順を適用し、到達条件を確認する</span></li>
        <li><strong>3. 保持された候補を比較</strong><span>手数と、実験モデルで比較できる観測値を並べる</span></li>
      </ol>
    </section>

    <section className={styles.section} aria-labelledby="claims">
      <h2 id="claims">AES が扱う三つの結果</h2>
      <div className={`${styles.columns} ${styles.three}`}>
        <article className={styles.card}>
          <h3>検証済みの数学的性質</h3>
          <p>同じ記号列は、指定した開始状態と座標の下で同じキューブ変換を表します。候補を物理表記どおりに再生して段階ゴールを確認し、証明が得られた場合は指定条件での最短手数を示します。</p>
        </article>
        <article className={styles.card}>
          <h3>正規の DomainDemandV1</h3>
          <p>Evaluate は HCA Documentation v1 に従い、Human State の遷移に対する Demand の観測状態と出典を記録します。正規の実装は Demand までです。</p>
        </article>
        <article className={styles.card}>
          <h3>実験的な実行観測</h3>
          <p>Solver は手順を実行する動作経路をシミュレーションします。観測は指定モデルの比較用で、DomainDemandV1 の記録とは別に扱います。</p>
        </article>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="search">
      <h2 id="search">探索で何を確かめるか</h2>
      <div className={styles.columns}>
        <article className={styles.card}>
          <h3>IDA* とパターンデータベース</h3>
          <p>IDA* は必要手数の上限を段階的に上げます。パターンデータベースは一部のピースや向きだけを考えた緩和問題を、ゴール側から幅優先で解いて作ります。実際に必要な手数を超えない距離の下限を使い、上限内に届かない枝を打ち切ります。</p>
          <p>証明の範囲はゴール・開始状態・座標・許可手・各記号を 1 手と数える規則で決まります。制限内に証明が得られない場合でも、検証済み候補が見つかることがあります。</p>
        </article>
        <article className={styles.card}>
          <h3>CFOP・Roux・ZZ の段階ゴール</h3>
          <p>たとえば CFOP の F2L は指定スロット、Roux の LSE は残り 6 エッジとセンターを含む完成状態、ZZ の EOCross は全エッジの向きと D クロスが目標です。</p>
          <p>CFOP の段階探索はセンターを基準に正規化し、キューブ全体の向きを同一視します。Roux と ZZ は固定空間座標を使い、M で動くセンターも物理位置のまま追跡します。</p>
        </article>
        <article className={styles.card}>
          <h3>独立した再生検証</h3>
          <p>探索とは別の処理で、物理記号列を Cube.js に適用します。ベンチマークでは許可手・手数・到達条件に加え、必要な Roux の中間保持条件も確認しました。</p>
        </article>
        <article className={styles.card}>
          <h3>パレート支配</h3>
          <p>比較できる目的すべてで候補 A が B と同等以上で、少なくとも一つで優れるとき、A は B を支配します。手数が多くても、モデル上の持ち替えなどで有利な候補が残ることがあります。判定は同じ探索条件とモデルで保持された、比較可能な候補の範囲に限ります。</p>
        </article>
      </div>
      <p className={styles.note}><a href={benchmarkLinks.solver}>手法・座標・探索条件の技術資料</a></p>
    </section>

    <section className={styles.section} aria-labelledby="execution">
      <h2 id="execution">記号列から実行の選択肢へ</h2>
      <p>同じ <code>R</code> でも、直前の持ち方は手順ごとに異なります。実験モデルは、手の向きや支持のしかたなどを抽象化した Human State を持ち、各記号に適用できる技法を探します。</p>
      <div className={`${styles.columns} ${styles.three}`}>
        <article className={styles.card}>
          <h3>技法と基本動作</h3>
          <p>指で押す、手首で回す、持ち替えるといった基本動作の列として、技法を表現します。</p>
        </article>
        <article className={styles.card}>
          <h3>持ち方との互換性</h3>
          <p>v2.1 は技法の開始条件を現在の持ち方と照合します。適合すれば持ち方を引き継ぎ、必要なら準備や持ち替えを記録します。</p>
        </article>
        <article className={styles.card}>
          <h3>複数の技法経路</h3>
          <p>v2.1 は異なる技法と到達状態の経路を一定数まで比較します。後続の手へのつながりが変わるため、同じ記号列にも複数の経路があります。</p>
        </article>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="sources">
      <h2 id="sources">指使いの資料とモデルの仮定</h2>
      <p>たとえば Ruwix は R 系の右手首駆動と支持のしかたを記述しています。左手の個々の接触点への対応はモデルの仮定です。動作後の指の位置や動作時間など、資料で確かめられない項目は不明として区別します。Solver の実行トレースで項目ごとの根拠を確認できます。</p>
      <ul className={styles.sourceList}>
        {instructional.map(([label, url]) => <li key={url}><a href={url}>{label}</a></li>)}
      </ul>
      <p className={styles.note}>指導資料は技法の記述の出典です。AES の比較値には、生理的負荷や実行速度の独立した校正がありません。<br /><a href={benchmarkLinks.execution}>技法・根拠・観測の仕様</a></p>
    </section>
  </ResearchPage>;
}
