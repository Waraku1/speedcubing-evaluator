"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { isSliceMove } from "@/lib/cube/executionNotation";
import type { SavedAlgorithm } from "@/lib/algorithm-library/algorithmLibrary";
import { comparisonObjectives, REFERENCE_OBJECTIVES as metrics, summarizePareto } from "@/lib/cfop-solver/substep-pareto";
import { TradeoffPlot, type CandidateRow } from "./substep-tradeoff-plot";
import type { ReferenceDemandVector } from "@/lib/cfop-solver/substep-reference-model";
import type { CandidateAnalysis, SubstepCandidate, SubstepResult } from "@/lib/cfop-solver/substep-types";

const statuses: Record<SubstepResult["status"], string> = {
  cancelled: "探索をキャンセルしました",
  searching: "探索中",
  "already-complete": "目標達成済み · 手順なし",
  optimal: "Optimal · 正規化ターン数",
  "best-found": "Best Found",
  "time-limit": "Time Limit Reached",
  "no-solution": "No Solution Found Within Budget",
};

type SortKey = "turnCount" | "actionCount" | "rotationCount" | keyof ReferenceDemandVector;


function sortedCandidates(rows: CandidateRow[], field: SortKey) {
  rows.sort((a, b) => a.candidate.turnCount - b.candidate.turnCount || a.candidate.actionCount - b.candidate.actionCount);
  if (field === "turnCount" || field === "actionCount" || field === "rotationCount") {
    return rows.sort((a, b) => a.candidate[field] - b.candidate[field]);
  }

  const comparable = rows.flatMap(row => row.analysis.status === "demand"
    ? [{ row, value: row.analysis.totals[field] }]
    : []).sort((a, b) => a.value - b.value);
  // Keep unsupported candidates in their move-count positions when sorting by Demand.
  let index = 0;
  return rows.map(row => row.analysis.status === "demand" ? comparable[index++].row : row);
}

export function DemandDetails({ candidate, analysis }: {
  candidate: SubstepCandidate;
  analysis: CandidateAnalysis;
}) {
  if (analysis.status === "unsupported") {
    return <p>{analysis.moves.join("、")} の参考モデルが未定義のため、手順全体の数値比較はできません。</p>;
  }
  return <div className="candidate-table">
    {analysis.experimentalProfile && <p className="small-note">実験的推定 · {analysis.experimentalProfile} · 実測による校正前</p>}
    <table>
      <thead><tr><th scope="col">手</th>{metrics.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
      <tbody>{analysis.vectors.map((vector, index) => <tr key={index}>
        <th scope="row">{index + 1}. {candidate.moves[index]}</th>
        {metrics.map(({ key }) => <td key={key}>{vector[key].toFixed(3)}</td>)}
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">合計</th>{metrics.map(({ key }) => <td key={key}>{analysis.totals[key].toFixed(3)}</td>)}</tr></tfoot>
    </table>
  </div>;
}

export function SubstepResults({
  result, selected, sliceAnalyses, experimentalSliceDemand, onSelect, onSave,
}: {
  result: SubstepResult;
  selected: string | null;
  sliceAnalyses: ReadonlyMap<string, CandidateAnalysis>;
  experimentalSliceDemand: boolean;
  onSelect: (candidate: SubstepCandidate) => void;
  onSave: (candidate: SubstepCandidate) => Promise<{ entry: SavedAlgorithm; duplicate: boolean }>;
}) {
  const [sort, setSort] = useState<SortKey>("turnCount");
  const [copyStatus, setCopyStatus] = useState("");
  const [saveFeedback, setSaveFeedback] = useState<{ text: string; id?: string } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [frontOnly, setFrontOnly] = useState(false);
  const comparison = result.comparison;
  const rows = useMemo(() => result.candidates.map(candidate => ({
    candidate, analysis: sliceAnalyses.get(candidate.algorithm) ?? candidate.analysis,
  })), [result.candidates, sliceAnalyses]);
  const pareto = useMemo(() => comparison ? summarizePareto(
    rows.map(row => ({ ...row, algorithm: row.candidate.algorithm })),
    ({ candidate, analysis }) => comparisonObjectives(candidate.turnCount, analysis),
  ) : null, [comparison, rows]);
  const plotRows = frontOnly && pareto ? rows.filter(row => pareto.nondominated.has(row.candidate.algorithm)) : rows;
  const sorted = sortedCandidates([...plotRows], sort);
  const shown = !comparison || expanded || sorted.length <= 10 ? sorted : (() => {
    const shortest = sorted.reduce((a, b) => b.candidate.turnCount < a.candidate.turnCount ? b : a);
    const unsupported = sorted.find(row => row.analysis.status === "unsupported");
    const byAlgorithm = new Map(sorted.map(row => [row.candidate.algorithm, row]));
    const selectedRow = selected ? byAlgorithm.get(selected) : undefined;
    const priority = [shortest, ...(selectedRow ? [selectedRow] : []), ...pareto!.extremeAlgorithms.flatMap(name => byAlgorithm.get(name) ?? []),
      ...(unsupported ? [unsupported] : []),
      ...sorted.filter(row => pareto!.nondominated.has(row.candidate.algorithm)), ...sorted];
    const representatives = new Set([...new Set(priority)].slice(0, 10));
    return sorted.filter(row => representatives.has(row));
  })();
  const reclassified = comparison && comparison.experimentalSliceDemand !== experimentalSliceDemand;
  const progress = result.status === "searching";
  async function copy(algorithm: string) {
    try {
      await navigator.clipboard.writeText(algorithm);
      setCopyStatus(`コピーしました · ${algorithm}`);
    } catch {
      setCopyStatus("コピーできませんでした。手順のテキストを選択してコピーしてください。");
    }
  }
  async function save(candidate: SubstepCandidate) {
    try {
      const { entry, duplicate } = await onSave(candidate);
      setSaveFeedback({ text: duplicate ? "Already in your library." : "Saved to this browser.", id: entry.id });
    } catch (error) {
      setSaveFeedback({ text: error instanceof Error ? error.message : "Could not save this algorithm." });
    }
  }

  return <section className="solver-panel" data-testid="substep-results">
    <div className="panel-heading"><div><h2>候補手順</h2>
      <p role="status">
        {comparison && progress ? (comparison.phase === "discovery" ? "Shortest discovery" : "Trade-off exploration") : statuses[result.status]}
        {result.provenLength !== null && ` · 最短 ${result.provenLength} ターン`}
        {result.timedOut && result.status === "optimal" && " · 候補の追加探索は時間上限に到達"}
        {` · ${comparison ? comparison.comparableCount + comparison.unsupportedCount : rows.length} 件 · ${(result.elapsedMs / 1000).toFixed(2)} 秒`}
      </p>
    </div></div>
    {comparison && <div className="comparison-summary">
      <p><strong>Best known turns</strong> {comparison.bestKnownLength ?? "—"} · <strong>Proven shortest</strong> {result.provenLength ?? "—"}</p>
      <p><strong>Retained at search</strong> {comparison.comparableCount} comparable · {comparison.unsupportedCount} unsupported</p>
      <p><strong>Search model</strong> {comparison.experimentalSliceDemand ? "Outer turns + uncalibrated slice-demand-v1" : "Outer turns"}</p>
      {comparison.bestKnownLength !== null && <p>Extra-turn reference: {result.provenLength !== null ? "proven shortest" : "best known"} + {comparison.extraTurns}.
        Exploration limit: {comparison.turnLimit} turns (depth cap {comparison.depthLimit}).</p>}
      <p><strong>Time budget</strong> {comparison.budgetMs / 1000} s</p>
      {reclassified && <p role="status">Retained candidates reclassified: {pareto?.comparableCount} comparable · {rows.length - (pareto?.comparableCount ?? 0)} unsupported. Re-search to explore under this model.</p>}
      <p className="small-note">Trade-offs are limited by the move grammar, time budget, allowance, and archive capacity. Reference estimates are provisional and can saturate.</p>
    </div>}
    {rows.length > 0 && <>
      <p className="small-note">Finger、Grip、Orientation、Continuity は候補比較用のモデル参考推定です。DomainDemandV1 とは別の指標です。</p>
      <p className="small-note">候補はすべて再生検証済みです。最短証明は正規化ターン数に適用されます。回転を含む候補は限定的な実行例です。</p>
      {comparison && pareto && !progress && <>
        <TradeoffPlot rows={plotRows} nondominated={pareto.nondominated} selected={selected} onSelect={onSelect} />
        <div className="candidate-settings">
          <label><input type="checkbox" checked={frontOnly} onChange={event => setFrontOnly(event.target.checked)} /> Non-dominated candidates only</label>
          {sorted.length > 10 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Show representatives" : `Show all ${sorted.length} retained candidates`}
          </button>}
        </div>
      </>}
      <div className="candidate-settings">
        <div className="candidate-sort">
          <label>並べ替え <select value={sort} onChange={event => setSort(event.target.value as SortKey)}>
            <option value="turnCount">Turn count · ターン数</option>
            <option value="actionCount">Action count · 動作数</option>
            <option value="rotationCount">Rotation count · 回転数</option>
            {metrics.map(({ key, label }) => <option key={key} value={key}>{label} 推定</option>)}
          </select></label>
        </div>
      </div>
      <div className="candidate-table">
        <table>
          <thead><tr><th scope="col">手順</th><th scope="col">外層</th><th scope="col">Slice</th><th scope="col">Wide</th><th scope="col">回転</th><th scope="col">ターン数</th><th scope="col">動作数</th><th scope="col">モデル参考推定</th><th scope="col">操作</th></tr></thead>
          <tbody>{shown.map(({ candidate, analysis }) => <tr key={candidate.algorithm} data-selected={selected === candidate.algorithm}>
            <th scope="row">
              <code>{candidate.algorithm}</code>
              {pareto?.nondominated.has(candidate.algorithm) && <small className="candidate-auf">Non-dominated in {progress ? "preview" : "retained set"}</small>}
              {comparison && candidate.turnCount > comparison.turnLimit && <small className="candidate-auf">Seed outside exploration depth</small>}
              {candidate.auf && <small className="candidate-auf">最終 AUF {candidate.auf}</small>}
            </th>
            <td>{candidate.outerCount}</td><td>{candidate.sliceCount}</td><td>{candidate.wideCount}</td><td>{candidate.rotationCount}</td>
            <td>{candidate.turnCount}</td><td>{candidate.actionCount}</td>
            <td>{analysis.status === "demand" ? <>
              {analysis.experimentalProfile && <small className="candidate-metric">実験的推定</small>}
              {metrics.map(({ key, label }) => <small className="candidate-metric" key={key}>{label} {analysis.totals[key].toFixed(2)}</small>)}
            </> : <small title={analysis.moves.join(", ")}>{analysis.moves.every(isSliceMove) ? "未定義のスライス手" : "数値比較不可"}</small>}</td>
            <td><div className="candidate-actions">
              <button type="button" onClick={() => onSelect(candidate)} aria-pressed={selected === candidate.algorithm}>再生・分析</button>
              <button type="button" onClick={() => void copy(candidate.algorithm)} aria-label={`${candidate.algorithm} をコピー`}>コピー</button>
              <button type="button" lang="en" onClick={() => void save(candidate)}>Save algorithm</button>
            </div></td>
          </tr>)}</tbody>
        </table>
      </div>
      {frontOnly && !shown.length && <p>No non-dominated candidates with complete estimates.</p>}
      <p role="status" aria-live="polite">{copyStatus}</p>
      {saveFeedback && <p role={saveFeedback.id ? "status" : "alert"} lang="en">
        {saveFeedback.text} {saveFeedback.id && <Link href={`/library#${saveFeedback.id}`}>Open in Library</Link>}
      </p>}
    </>}
  </section>;
}
