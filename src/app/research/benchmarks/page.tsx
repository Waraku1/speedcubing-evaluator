import { Text } from "@/components/i18n/Locale";
import { ResearchPage } from "../../../components/research/ResearchPage";
import { EvidenceTable } from "../../../components/research/EvidenceTable";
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
  ["search", "bench.timeSearch"], ["alternatives", "ui.multiCompare"], ["coverage", "ui.modelCoverage"],
  ["verification", "ui.verification"], ["browser", "ui.browserTiming"], ["limits", "ui.limits"],
] as const;

const stages: Record<string, string> = {
  "cfop / f2l": "CFOP · F2L", "cfop / oll": "CFOP · OLL", "cfop / pll": "CFOP · PLL",
  "roux / first-block": "Roux · First Block", "roux / second-block": "Roux · Second Block",
  "roux / cmll": "Roux · CMLL", "roux / lse": "Roux · LSE", "zz / eo": "ZZ · EO",
  "zz / eocross": "ZZ · EOCross", "zz / zz-f2l": "ZZ · F2L", "zz / ocll": "ZZ · OCLL", "zz / zz-pll": "ZZ · PLL",
};

const browserMeasures = [
  ["homepage", "bench.timeHome"], ["example", "bench.timeExample"], ["search", "bench.timeSearch"], ["selection", "bench.timeSelection"],
  ["playback", "bench.timePlayback"], ["save", "bench.timeSave"], ["library", "bench.timeLibrary"],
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
        <h1 id="benchmark-title"><Text id="ui.benchTitle" /></h1>
        <p><Text id="ui.benchIntro" /></p>
        <div className={styles.actions}>
          <a href={benchmarkLinks.protocol} className={styles.primaryAction}><Text id="ui.protocol" /></a>
          <a href={benchmarkLinks.results} className={styles.secondaryAction}><Text id="ui.recordedResults" /></a>
        </div>
      </div>
      <dl className={styles.heroPanel}>
        <div><dt><Text id="ui.frozenCases" /></dt><dd><Text id="copy.benchmark.frozen" values={{cases: counts.cases, stages: data.stages.length, perStage: stageCounts}} /></dd></div>
        <div><dt><Text id="ui.completedSearch" /></dt><dd>{ratio(counts.completed, counts.planned)} 件</dd></div>
        <div><dt><Text id="ui.supplementSearch" /></dt><dd>{ratio(counts.supplementCompleted, counts.supplements)} 件</dd></div>
      </dl>
    </section>

    <nav className={styles.jumps} aria-label="Benchmarks">
      {sections.map(([id, title]) => <a key={id} href={`#${id}`}><Text id={title} /></a>)}
    </nav>
    <p className={styles.scrollHint}><Text id="ui.scrollTable" /></p>

    <section className={styles.section} id="search" aria-labelledby="search-title">
      <h2 id="search-title"><Text id="ui.searchPerf" /></h2>
      <p><Text id="ui.benchDiscovery" /></p>
      <EvidenceTable caption="bench.overall" headings={["bench.configuration", "bench.discoveryRate", "bench.certificateRate", "bench.timeoutRate", "bench.median", "P95", "bench.maximum"]}>
        <tr><th scope="row">Standard</th><TimingCells row={search.standard} /></tr>
        <tr><th scope="row">Deep</th><TimingCells row={search.deep} /></tr>
        <tr><th scope="row">Cold Standard</th><TimingCells row={search.cold} /></tr>
      </EvidenceTable>
      <p><Text id="ui.benchBudget" />{" "}{count(bounds.standardMs)}{" "}<Text id="ui.benchDeep" />{" "}{count(bounds.deepMs)}{" "}<Text id="ui.benchP95" /></p>
      <EvidenceTable caption="bench.stage" headings={["bench.goal", "bench.discovery", "bench.certificate", "bench.timeout", "bench.medianMs", "bench.p95Ms", "bench.maxMs"]}>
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
      <EvidenceTable caption="bench.pairs" headings={["bench.order", "bench.pairCount", "bench.both", "bench.left", "bench.right", "bench.neither", "bench.delta"]}>
        <PairRow name="Standard → Deep" row={standardDeep} />
        <PairRow name="Cold → Warm Standard" row={coldWarm} />
      </EvidenceTable>
      <div className={styles.note}>
        <p><Text id="ui.benchPaired" />{ms(standardDeep.median_right_minus_left_ms)}{" "}<Text id="ui.benchDeepLimit" /></p>
        <p><Text id="ui.benchCold" />{" "}{ms(data.coldProcessMedianMs)}{" "}<Text id="ui.benchColdEngine" /></p>
      </div>
    </section>

    <section className={styles.section} id="alternatives" aria-labelledby="alternatives-title">
      <h2 id="alternatives-title"><Text id="ui.multiCompare" /></h2>
      <p><Text id="ui.eligibleNote" /></p>
      <EvidenceTable caption="bench.alternatives" headings={["bench.modelExtra", "bench.comparable", "bench.eligible", "bench.all"]}>
        {data.alternatives.map(row => <tr key={row.configuration}>
          <th scope="row">{row.configuration.replace("B-legacy-", "Legacy +").replace("B-v2.1-", "v2.1 +")}</th>
          <td>{ratio(row.comparable, row.comparable + row.incomplete)}</td>
          <td>{rate(row.longer_alternatives, row.eligible)}</td>
          <td>{rate(row.longer_alternatives, row.completed)}</td>
        </tr>)}
      </EvidenceTable>
      <EvidenceTable caption="bench.allowance" headings={["bench.model", "bench.pairCount", "bench.adds", "bench.same", "bench.longerOnly"]}>
        {([["Legacy", data.pairs["B-legacy-0/B-legacy-2"]], ["v2.1", data.pairs["B-v2.1-0/B-v2.1-2"]]] as const).map(([model, row]) => <tr key={model}>
          <th scope="row">{model}</th><td>{ratio(row.paired, row.planned_pairs)}</td>
          <td>{row.right_adds_verified_alternative}</td><td>{row.same_verified_algorithm_set}</td><td>{row.right_only_longer}</td>
        </tr>)}
      </EvidenceTable>
      <p><Text id="ui.retainedPareto" /></p>
    </section>

    <section className={styles.section} id="coverage" aria-labelledby="coverage-title">
      <h2 id="coverage-title"><Text id="ui.modelCoverage" /></h2>
      <p><Text id="ui.commonCorpus" />{" "}{count(coverage.algorithms)}{" "}<Text id="ui.commonCorpusNote" /></p>
      <EvidenceTable caption="bench.coverage" headings={["bench.model", "bench.completeVector", "bench.modeledTokens", "bench.analysisMedian"]}>
        {coverage.models.map(row => <tr key={row.model}>
          <th scope="row">{row.model}</th>
          <td><Coverage observed={row.complete} total={row.algorithms} /></td>
          <td><Coverage observed={row.modeled} total={row.token_observations} /></td>
          <td>{precise.format(row.median_analysis_ms)}</td>
        </tr>)}
      </EvidenceTable>
      <p><Text id="ui.coverageNote" /></p>
    </section>

    <section className={styles.section} id="verification" aria-labelledby="verification-title">
      <h2 id="verification-title"><Text id="ui.verification" /></h2>
      <dl className={styles.numbers}>
        <div><dt><Text id="ui.replayed" /></dt><dd>{count(verification.candidates)}</dd></div>
        <div><dt><Text id="ui.invalidCandidates" /></dt><dd>{count(verification.invalid)}</dd></div>
        <div><dt><Text id="ui.dominanceDisagreements" /></dt><dd>{count(verification.dominanceDisagreements)}</dd></div>
        <div><dt><Text id="ui.oracleAttempts" /></dt><dd>{count(verification.oracleAttempts)}</dd></div>
        <div><dt><Text id="ui.oracleMatches" /></dt><dd>{count(verification.oracleMatches)}</dd></div>
        <div><dt><Text id="ui.oracleUnresolved" /></dt><dd>{count(verification.oracleUnresolved)}</dd></div>
        <div><dt><Text id="ui.oracleDisagreements" /></dt><dd>{count(verification.oracleDisagreements)}</dd></div>
      </dl>
      <p><Text id="ui.oracleScope" /></p>
    </section>

    <section className={styles.section} id="browser" aria-labelledby="browser-title">
      <h2 id="browser-title"><Text id="ui.browserTiming" /></h2>
      <p>Chromium {browser.chromium}<Text id="ui.browserNode" />{" "}{browser.node}<Text id="ui.browserViewport" />{" "}{browser.viewport.join(" × ")}<Text id="ui.browserStudy" /></p>
      <EvidenceTable caption="bench.browser" headings={["bench.example", ...browserMeasures.map(([, label]) => label)]}>
        {browser.output.map(row => <tr key={row.example}>
          <th scope="row">{row.example}</th>
          {browserMeasures.map(([key]) => <td key={key}>{row.times[key] == null ? <Text id="ui.notMeasured" /> : ms(row.times[key])}</td>)}
        </tr>)}
      </EvidenceTable>
      {browser.output.filter(row => row.error).map(row => <p key={row.example}>{row.example}{" "}<Text id="ui.browserError" />{" "}{row.error}</p>)}
      <p><Text id="ui.nodeEnvironment" />{" "}{environment.node}、{environment.os} {environment.release} ({environment.arch})、{environment.cpu}<Text id="ui.logicalProcessors" />{" "}{environment.logicalCPUs}<Text id="ui.environmentMemory" />{" "}{count(environment.memoryBytes)}{" "}<Text id="ui.sequential" />{" "}<a href={benchmarkLinks.browser}><Text id="ui.browserRecords" /></a></p>
    </section>

    <section className={styles.section} id="limits" aria-labelledby="limits-title">
      <h2 id="limits-title"><Text id="ui.limits" /></h2>
      <ul className={styles.limits}>
        <li><Text id="ui.constructedCases" /></li>
        <li><Text id="ui.deepMisses" />{" "}{counts.cases - search.deep.verified}{" "}<Text id="ui.deepBreakdown" />{" "}{deepMisses.map(row => `${stages[row.stage] ?? row.stage} ${row.cases - row.deep.verified} 件`).join("、")}<Text id="ui.endStatement" /></li>
        <li><Text id="ui.noPhysicalCalibration" /></li>
      </ul>
      <details className={styles.identity}>
        <summary><Text id="ui.evidenceIdentities" /></summary>
        <dl>
          <div><dt><Text id="ui.measuredProduct" /></dt><dd><a href={benchmarkLinks.source}><code>{identity.source}</code></a></dd></div>
          <div><dt><Text id="ui.datasetHash" /></dt><dd><code>{identity.dataset}</code></dd></div>
          <div><dt><Text id="ui.configHash" /></dt><dd><code>{identity.configuration}</code></dd></div>
          <div><dt><Text id="ui.artifactCommit" /></dt><dd><a href={benchmarkLinks.commit}><code>{identity.artifacts}</code></a></dd></div>
        </dl>
      </details>
      <p><Text id="ui.reproductionRoot" />{" "}<code>python scripts/generate-research-evidence.py</code>{" "}<Text id="ui.reproductionCommand" /><code>--check</code>{" "}<Text id="ui.reproductionCheck" /></p>
      <p><Text id="ui.rawEvidenceNote" />{" "}<a href={benchmarkLinks.artifacts}><Text id="ui.rawEvidence" /></a></p>
    </section>
  </ResearchPage>;
}
