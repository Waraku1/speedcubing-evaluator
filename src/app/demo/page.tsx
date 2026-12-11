import Link from "next/link";
import { ResearchPage } from "../../components/research/ResearchPage";
import styles from "../../components/research/research.module.css";
import { exampleId, SOLVER_EXAMPLES } from "../../lib/ui/solverExamples";

export const dynamic = "force-dynamic";

export const metadata = { title: "ガイド付きデモ | AES", description: "AES Solver の四つの検証済み設定で、ライブ探索から再生と保存まで体験。" };

const highlights = {
  "beyond-shortest": "最短証明を確認し、一覧で非支配と表示された長めの候補があれば、最短候補と比較します。",
  "human-execution": "候補を選び、実行トレースを展開します。R または L を含む候補があれば、手首駆動の根拠と持ち替えの仮定を見比べます。",
  "roux-lse": "M を含む候補を再生し、固定空間座標で動いたセンターがゴール位置に戻る様子を確認します。",
  "zz-eocross": "候補を再生し、全エッジの向きと D クロスを合わせる段階ゴールを確認します。",
} as const;

export default function Demo() {
  return <ResearchPage path="/demo">
    <section className={styles.hero} aria-labelledby="demo-title">
      <div>
        <h1 id="demo-title"><span className={styles.phrase}>候補を探し、</span><wbr /><span className={styles.phrase}>比べて、再生する</span></h1>
        <p>Solver の四つの設定でライブ探索を試せます。物理キューブもアカウントも不要です。保存した手順は、このブラウザの Library で開けます。</p>
        <div className={styles.actions}><a className={styles.primaryAction} href="#examples">例を選ぶ</a></div>
      </div>
      <ol className={styles.heroPanel} aria-label="デモの流れ">
        <li><strong>探索</strong><span>検証済み候補と最短証明の有無を読む</span></li>
        <li><strong>比較</strong><span>代替候補の物理表記と実行トレースを見る</span></li>
        <li><strong>再生と保存</strong><span>1 手ずつ確認して Library に残す</span></li>
      </ol>
    </section>

    <section id="examples" className={styles.section} aria-labelledby="example-title">
      <h2 id="example-title">例を選ぶ</h2>
      <div className={styles.columns}>
        {SOLVER_EXAMPLES.map(example => {
          const label = example.label.slice(example.label.indexOf("·") + 2);
          const id = exampleId(example);
          return <article key={id} className={styles.card}>
            <p className={styles.tag}>{example.method.toUpperCase()}</p>
            <h3 lang="en">{label}</h3>
            <p>{example.description}</p>
            <p>{highlights[example.id as keyof typeof highlights]}</p>
            <Link className={styles.primaryAction} href={`/solver?example=${id}`} aria-label={`${label} を Solver で開く`}>Solver で開く</Link>
          </article>;
        })}
      </div>
    </section>

    <section className={styles.section} aria-labelledby="guide-title">
      <h2 id="guide-title">Solver での操作</h2>
      <ol className={styles.guide}>
        <li>例を開き、Solver で <b lang="en">Search</b> を押します。例を開くと入力と設定が読み込まれます。</li>
        <li>結果で <b lang="en">Proven shortest</b> を確認します。証明付きの最短手数と、証明が得られていない最良候補を見分けます。</li>
        <li>候補一覧から別の候補を選び、選択した候補の実行トレースで観測・根拠・不明項目を開きます。</li>
        <li><b>次へ →</b> で手順を 1 手ずつ再生します。<b lang="en">Save algorithm</b> を押し、<b lang="en">Open in Library</b> から保存した手順を開きます。</li>
        <li>Solver または Library の上部ナビゲーションで <b lang="en">Demo</b> を選び、ここに戻ります。</li>
      </ol>
      <aside className={styles.note} aria-label="ライブ探索と計測記録">
        <p>ライブ探索には時間・深さ・保持件数の上限があり、以前の候補や証明が再現されない場合があります。返った候補があれば比較や再生を続け、候補が無ければ別の例へ進めます。</p>
        <p>過去の計測値は、対象ソースを明記した別ページで確認できます。 <Link href="/research/benchmarks#browser">AES-07B のブラウザ計測</Link></p>
      </aside>
    </section>
  </ResearchPage>;
}
