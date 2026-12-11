import { EvidenceTable, ResearchPage } from "../../../components/research/ResearchPage";
import styles from "../../../components/research/research.module.css";
import data from "../../../lib/research/benchmark-summary.json";
import { benchmarkLinks } from "../../../lib/research/evidence-links";

export const dynamic = "force-dynamic";

export const metadata = { title: "ベンチマーク | AES", description: "AES-07B の凍結ケース、探索の実測値、独立再生と実行モデルの観測範囲。" };

const integer = new Intl.NumberFormat("ja-JP");
const decimal = new Intl.NumberFormat("ja-JP", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const precise = new Intl.NumberFormat("ja-JP", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const count = (value: number) => integer.format(value);
const ms = (value: number) => decimal.format(value);
const ratio = (n: number, total: number) => `${count(n)} / ${count(total)}`;
const rate = (n: number, total: number) => `${ratio(n, total)} (${ms(100 * n / total)}%)`;

const sections = [
  ["search", "探索"], ["alternatives", "複数目的の比較"], ["coverage", "モデルの網羅率"],
  ["verification", "独立検証"], ["browser", "ブラウザ計測"], ["limits", "限界と再現手順"],
] as const;

const stages: Record<string, string> = {
  "cfop / f2l": "CFOP · F2L", "cfop / oll": "CFOP · OLL", "cfop / pll": "CFOP · PLL",
  "roux / first-block": "Roux · First Block", "roux / second-block": "Roux · Second Block",
  "roux / cmll": "Roux · CMLL", "roux / lse": "Roux · LSE", "zz / eo": "ZZ · EO",
  "zz / eocross": "ZZ · EOCross", "zz / zz-f2l": "ZZ · F2L", "zz / ocll": "ZZ · OCLL", "zz / zz-pll": "ZZ · PLL",
};

const browserMeasures = [
  ["homepage", "ホーム表示"], ["example", "例の読込"], ["search", "探索"], ["selection", "候補選択"],
  ["playback", "再生"], ["save", "保存"], ["library", "Library 表示"],
] as const;

type Timings = typeof data.search.standard;
type Comparison = typeof data.pairs["A-standard/A-deep"];

function TimingCells({ row }: { row: Timings }) {
  return <>
    <td>{rate(row.verified, row.completed)}</td>
    <td>{rate(row.proved, row.completed)}</td>
    <td>{rate(row.timeouts, row.completed)}</td>
    <td>{ms(row.median_ms)}</td><td>{ms(row.p95_ms)}</td><td>{ms(row.max_ms)}</td>
  </>;
}

function PairRow({ name, row }: { name: string; row: Comparison }) {
  return <tr>
    <th scope="row">{name}</th><td>{ratio(row.paired, row.planned_pairs)}</td>
    <td>{row.both_success}</td><td>{row.left_only}</td><td>{row.right_only}</td><td>{row.neither}</td>
    <td>{ms(row.median_right_minus_left_ms)}</td>
  </tr>;
}

function Coverage({ observed, total }: { observed: number; total: number }) {
  return <>{rate(observed, total)}<span className={styles.bar} aria-hidden="true">
    <span style={{ width: `${100 * observed / total}%` }} />
  </span></>;
}

export default function Benchmarks() {
  const { identity, counts, bounds, search, coverage, verification, browser, environment } = data;
  const standardDeep = data.pairs["A-standard/A-deep"];
  const coldWarm = data.pairs["cold-standard/A-standard"];
  const deepMisses = data.stages.filter(row => row.deep.verified < row.cases);
  const stageCounts = [...new Set(data.stages.map(row => row.cases))].join(" / ");
  return <ResearchPage path="/research/benchmarks">
    <section className={styles.hero} aria-labelledby="benchmark-title">
      <div>
        <h1 id="benchmark-title">ベンチマーク結果</h1>
        <p>AES-07B が計測した AES-07A の凍結記録です。段階ゴールを見つけた割合、最短証明、保持候補の比較と、実行モデルの観測範囲を確認できます。</p>
        <div className={styles.actions}>
          <a href={benchmarkLinks.protocol} className={styles.primaryAction}>測定プロトコル</a>
          <a href={benchmarkLinks.results} className={styles.secondaryAction}>記録された結果</a>
        </div>
      </div>
      <dl className={styles.heroPanel}>
        <div><dt>凍結ケース</dt><dd>{count(counts.cases)} 件 · {data.stages.length} 段階 × {stageCounts} 件</dd></div>
        <div><dt>完了した探索 / 計画</dt><dd>{ratio(counts.completed, counts.planned)} 件</dd></div>
        <div><dt>完了した補足探索 / 計画</dt><dd>{ratio(counts.supplementCompleted, counts.supplements)} 件</dd></div>
      </dl>
    </section>

    <nav className={styles.jumps} aria-label="ベンチマークの目次">
      {sections.map(([id, title]) => <a key={id} href={`#${id}`}>{title}</a>)}
    </nav>
    <p className={styles.scrollHint}>表は横にスクロールできます。</p>

    <section className={styles.section} id="search" aria-labelledby="search-title">
      <h2 id="search-title">探索性能</h2>
      <p>「発見」は再生検証を通った候補が 1 件以上、「証明」は指定条件の最短手数を証明したケースです。候補や証明を得た後でも、追加の探索で時間上限に達する場合があります。</p>
      <EvidenceTable caption="全ケースの結果と実測時間（ms）" headings={["設定", "検証済み発見率", "最短証明率", "時間上限到達率", "中央値", "P95", "最大"]}>
        <tr><th scope="row">Standard</th><TimingCells row={search.standard} /></tr>
        <tr><th scope="row">Deep</th><TimingCells row={search.deep} /></tr>
        <tr><th scope="row">Cold Standard</th><TimingCells row={search.cold} /></tr>
      </EvidenceTable>
      <p>設定上の予算は Standard {count(bounds.standardMs)} ms、Deep {count(bounds.deepMs)} ms です。表は時間上限や不成立のケースも含むエンジンの実測値で、終了処理を含めて予算を超えることがあります。P95 は小さい順に並べた 95% の順位です。</p>
      <EvidenceTable caption="段階別の実測値（Standard / Deep）" headings={["ゴール", "検証済み発見", "最短証明", "時間上限到達", "中央値 (ms)", "P95 (ms)", "最大 (ms)"]}>
        {data.stages.map(({ stage, standard, deep }) => <tr key={stage}>
          <th scope="row">{stages[stage] ?? stage}</th>
          <td>{ratio(standard.verified, standard.completed)} · {ratio(deep.verified, deep.completed)}</td>
          <td>{standard.proved} / {deep.proved}</td>
          <td>{standard.timeouts} / {deep.timeouts}</td>
          <td>{ms(standard.median_ms)} / {ms(deep.median_ms)}</td>
          <td>{ms(standard.p95_ms)} / {ms(deep.p95_ms)}</td>
          <td>{ms(standard.max_ms)} / {ms(deep.max_ms)}</td>
        </tr>)}
      </EvidenceTable>
      <EvidenceTable caption="同じケースで比較した検証済み候補の発見" headings={["左 → 右", "対 / 計画", "両方", "左のみ", "右のみ", "いずれもなし", "右 − 左の差の中央値 (ms)"]}>
        <PairRow name="Standard → Deep" row={standardDeep} />
        <PairRow name="Cold → Warm Standard" row={coldWarm} />
      </EvidenceTable>
      <div className={styles.note}>
        <p>Deep の単独中央値はわずかに小さく、同じケースを対応させた差（Deep − Standard）の中央値は +{ms(standardDeep.median_right_minus_left_ms)} ms でした。この計測から Deep のほうが速いとは判断できません。</p>
        <p>Cold は毎回新しい Node プロセスで実行しました。起動から終了までを含む Cold の実測中央値は {ms(data.coldProcessMedianMs)} ms です。表の Cold → Warm の差はエンジン時間を比較しています。</p>
      </div>
    </section>

    <section className={styles.section} id="alternatives" aria-labelledby="alternatives-title">
      <h2 id="alternatives-title">複数目的の比較</h2>
      <p>同じケースで、最短から許容する追加手数を +0 と +2 に設定しました。長い非支配候補を数える適格ケースは、最短証明と完全な比較ベクトルを持つ候補が 1 件以上あるものです。</p>
      <EvidenceTable caption="長い非支配候補が見つかったケース" headings={["モデル・追加手数", "比較可能 / 保持候補", "長い候補あり / 適格", "長い候補あり / 全観測"]}>
        {data.alternatives.map(row => <tr key={row.configuration}>
          <th scope="row">{row.configuration.replace("B-legacy-", "Legacy +").replace("B-v2.1-", "v2.1 +")}</th>
          <td>{ratio(row.comparable, row.comparable + row.incomplete)}</td>
          <td>{rate(row.longer_alternatives, row.eligible)}</td>
          <td>{rate(row.longer_alternatives, row.completed)}</td>
        </tr>)}
      </EvidenceTable>
      <EvidenceTable caption="対応のある +0 → +2 比較" headings={["モデル", "対 / 計画", "検証済み手順が増加", "同じ検証済み集合", "+2 のみで長い候補"]}>
        {([["Legacy", data.pairs["B-legacy-0/B-legacy-2"]], ["v2.1", data.pairs["B-v2.1-0/B-v2.1-2"]]] as const).map(([model, row]) => <tr key={model}>
          <th scope="row">{model}</th><td>{ratio(row.paired, row.planned_pairs)}</td>
          <td>{row.right_adds_verified_alternative}</td><td>{row.same_verified_algorithm_set}</td><td>{row.right_only_longer}</td>
        </tr>)}
      </EvidenceTable>
      <p>非支配の判定は、条件とモデルをそろえた探索で保持された、完全な比較ベクトルを持つ候補の間に限ります。探索で保持されなかった手順を含む全体のパレート集合は求めていません。</p>
    </section>

    <section className={styles.section} id="coverage" aria-labelledby="coverage-title">
      <h2 id="coverage-title">実行モデルの網羅率</h2>
      <p>再生検証済みの共通コーパス {count(coverage.algorithms)} 手順を、四つのモデルで解析しました。手順全体の比較ベクトルが揃う割合と、個々のターン記号の出現に対しモデルで観測できた割合を別々に示します。</p>
      <EvidenceTable caption="共通コーパスで実行モデルが観測できた範囲" headings={["モデル", "完全なベクトル / 手順", "モデル化済み / 記号の出現", "解析中央値 (ms)"]}>
        {coverage.models.map(row => <tr key={row.model}>
          <th scope="row">{row.model}</th>
          <td><Coverage observed={row.complete} total={row.algorithms} /></td>
          <td><Coverage observed={row.modeled} total={row.token_observations} /></td>
          <td>{precise.format(row.median_analysis_ms)}</td>
        </tr>)}
      </EvidenceTable>
      <p>網羅率はモデルが観測値を返せる範囲です。予測精度の測定には、別途実測との照合が必要です。</p>
    </section>

    <section className={styles.section} id="verification" aria-labelledby="verification-title">
      <h2 id="verification-title">独立検証</h2>
      <dl className={styles.numbers}>
        <div><dt>独立再生した候補</dt><dd>{count(verification.candidates)}</dd></div>
        <div><dt>無効候補</dt><dd>{count(verification.invalid)}</dd></div>
        <div><dt>保持集合の支配判定の不一致</dt><dd>{count(verification.dominanceDisagreements)}</dd></div>
        <div><dt>浅い独立探索の試行</dt><dd>{count(verification.oracleAttempts)}</dd></div>
        <div><dt>最短証明と距離が一致</dt><dd>{count(verification.oracleMatches)}</dd></div>
        <div><dt>独立探索で距離が未確定</dt><dd>{count(verification.oracleUnresolved)}</dd></div>
        <div><dt>観測された最短距離の不一致</dt><dd>{count(verification.oracleDisagreements)}</dd></div>
      </dl>
      <p>独立探索には深さ 4 と 100,000 状態の上限があります。距離が未確定のケースは一致の件数に含みません。</p>
    </section>

    <section className={styles.section} id="browser" aria-labelledby="browser-title">
      <h2 id="browser-title">ブラウザ計測</h2>
      <p>Chromium {browser.chromium}、Node {browser.node}、表示領域 {browser.viewport.join(" × ")}。例ごとに新しいブラウザコンテキストを使い、自動操作から期待する表示までを 1 回ずつ計測しました。人を対象としたユーザビリティ調査は行っていません。</p>
      <EvidenceTable caption="四つの例の自動操作で観測した経過時間（ms）" headings={["例", ...browserMeasures.map(([, label]) => label)]}>
        {browser.output.map(row => <tr key={row.example}>
          <th scope="row">{row.example}</th>
          {browserMeasures.map(([key]) => <td key={key}>{row.times[key] == null ? "未計測" : ms(row.times[key])}</td>)}
        </tr>)}
      </EvidenceTable>
      {browser.output.filter(row => row.error).map(row => <p key={row.example}>{row.example} の自動操作エラー: {row.error}</p>)}
      <p>探索の計測環境は Node {environment.node}、{environment.os} {environment.release} ({environment.arch})、{environment.cpu}、報告値は論理 CPU {environment.logicalCPUs}、メモリ {count(environment.memoryBytes)} バイトです。探索は逐次実行しました。 <a href={benchmarkLinks.browser}>ブラウザの計測記録</a></p>
    </section>

    <section className={styles.section} id="limits" aria-labelledby="limits-title">
      <h2 id="limits-title">限界と再現手順</h2>
      <ul className={styles.limits}>
        <li>作成したケースの集計です。競技者や実際に出現する局面の母集団を代表する標本ではありません。</li>
        <li>許可する手の集合、深さ、時間には上限があります。Deep で検証済み候補を返せなかった {counts.cases - search.deep.verified} 件の内訳は {deepMisses.map(row => `${stages[row.stage] ?? row.stage} ${row.cases - row.deep.verified} 件`).join("、")}です。</li>
        <li>実験モデルの観測には欠落があります。生理的負荷や実行速度の独立した校正、実機カメラの検証は行っていません。</li>
      </ul>
      <details className={styles.identity}>
        <summary>測定対象と凍結データの識別子</summary>
        <dl>
          <div><dt>計測対象の AES-07A ソース</dt><dd><a href={benchmarkLinks.source}><code>{identity.source}</code></a></dd></div>
          <div><dt>データセット SHA-256</dt><dd><code>{identity.dataset}</code></dd></div>
          <div><dt>計測設定 SHA-256</dt><dd><code>{identity.configuration}</code></dd></div>
          <div><dt>ベンチマーク成果物のコミット</dt><dd><a href={benchmarkLinks.commit}><code>{identity.artifacts}</code></a></dd></div>
        </dl>
      </details>
      <p>リポジトリのルートで <code>python scripts/generate-research-evidence.py</code> を実行すると、保存済みの証拠からこのページの集計を再生成できます。<code>--check</code> は追跡中の集計とバイト単位で照合します。探索の再実行は不要です。</p>
      <p>生の記録と測定プロトコルは、計測成果物のコミットから参照できます。 <a href={benchmarkLinks.artifacts}>凍結データと生の記録</a></p>
    </section>
  </ResearchPage>;
}
