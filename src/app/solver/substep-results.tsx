"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import { useMemo, useState } from "react";
import { REFERENCE_OBJECTIVES as metrics, summarizePareto } from "@/lib/cfop-solver/substep-pareto";
import { TradeoffPlot, type CandidateRow } from "./substep-tradeoff-plot";
import { V21_OBJECTIVES } from "@/lib/experimental-execution/v2_1/contracts";
import { V2_OBJECTIVES } from "@/lib/experimental-execution/v2/contracts";
import { EVENT_OBJECTIVES } from "@/lib/experimental-execution/contracts";
import type { CandidateAnalysis, SubstepCandidate, SubstepResult } from "@/lib/cfop-solver/substep-types";
import { CandidateActions, type SaveCandidate } from "./candidate-actions";

type Model = "legacy" | "stateful" | "v2" | "v2.1";
type Axis = { key: string; label: string };

export function DemandDetails({ candidate, analysis }: {
  candidate: SubstepCandidate; analysis: CandidateAnalysis;
}) {
  if (analysis.status === "unsupported") return <p><Text id="ui.motionUnavailable" />{" "}<code>{analysis.moves.join("、")}</code></p>;
  return <div className="candidate-table">
    {analysis.experimentalProfile && <p className="small-note"><Text id="ui.experimentTag" />{" "}{analysis.experimentalProfile}{" "}<Text id="ui.uncalibrated" /></p>}
    <table>
      <thead><tr><th scope="col"><Text id="ui.moveJa" /></th>{metrics.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}</tr></thead>
      <tbody>{analysis.vectors.map((vector, index) => <tr key={index}>
        <th scope="row">{index + 1}. {candidate.moves[index]}</th>
        {metrics.map(({ key }) => <td key={key}>{vector[key].toFixed(3)}</td>)}
      </tr>)}</tbody>
      <tfoot><tr><th scope="row"><Text id="ui.totalJa" /></th>{metrics.map(({ key }) => <td key={key}>{analysis.totals[key].toFixed(3)}</td>)}</tr></tfoot>
    </table>
  </div>;
}

function details(row: CandidateRow, axes: readonly Axis[]) {
  const { candidate, execution, executionV2, execution21, analysis, point } = row;
  const summary = execution21 ?? executionV2 ?? execution;
  const unsupported = summary?.unknownTechniques ?? (analysis.status === "unsupported" ? analysis.moves : []);
  return <details className="metric-details">
    <summary><Text id="ui.metricDetails" /></summary>
    <p><Text id="ui.outerJa" />{" "}{candidate.outerCount}{" "}<Text id="ui.sliceUnit" />{" "}{candidate.sliceCount}{" "}<Text id="ui.wideUnit" />{" "}{candidate.wideCount}{" "}<Text id="ui.rotationUnit" />{" "}{candidate.rotationCount}{" "}<Text id="ui.actionUnit" />{" "}{candidate.actionCount}</p>
    {summary && <p>{summary.modeledActions}/{summary.actionCount}{" "}<Text id="ui.modeledActions" /></p>}
    {axes.map(({ key, label }, index) => {
      const value = point?.objectives[index + 1] ??
        (summary?.observations as Readonly<Record<string, { value: number | null }>> | undefined)?.[key]?.value;
      return <small className="candidate-metric" key={key}>{label} · {value == null ? <Text id="ui.unknownLabel" /> : Number(value.toFixed(3))}</small>;
    })}
    {unsupported.length > 0 && <small><Text id="ui.noModeledMoves" />{" "}<code>{unsupported.join(" ")}</code></small>}
  </details>;
}

export function SubstepResults({ result, rows, selected, model, reclassified, pending, onSelect, onSave, fixedFrame = false,
  activeProfile, scope, budget,
}: {
  result: SubstepResult; selected: string | null; rows: CandidateRow[]; model: Model;
  reclassified: boolean; pending?: boolean; onSelect: (candidate: SubstepCandidate) => void; onSave: SaveCandidate;
  fixedFrame?: boolean; activeProfile: string; scope: string; budget: number;
}) {
  const { t: localize } = useLocale();
  const [sort, setSort] = useState("turnCount");
  const [expanded, setExpanded] = useState(false);
  const [frontOnly, setFrontOnly] = useState(false);
  const comparison = result.comparison;
  const experimental = model !== "legacy";
  const axes = model === "v2.1" ? V21_OBJECTIVES : model === "v2" ? V2_OBJECTIVES : experimental ? EVENT_OBJECTIVES : metrics;
  const activeSort = axes.some(axis => axis.key === sort) || ["turnCount", "actionCount", "rotationCount"].includes(sort) ? sort : "turnCount";
  const pareto = useMemo(() => summarizePareto(rows.map(row => ({ ...row, algorithm: row.candidate.algorithm })), row => row.point), [rows]);
  const progress = result.status === "searching";
  const plotRows = frontOnly && !pending ? rows.filter(row => !row.point || pareto.nondominated.has(row.candidate.algorithm)) : rows;
  const metricIndex = axes.findIndex(axis => axis.key === activeSort);
  const sorted = [...plotRows].sort((a, b) => {
    const metric = metricIndex >= 0 ? (a.point?.objectives[metricIndex + 1] ?? Infinity) - (b.point?.objectives[metricIndex + 1] ?? Infinity)
      : a.candidate[activeSort as "turnCount" | "actionCount" | "rotationCount"] - b.candidate[activeSort as "turnCount" | "actionCount" | "rotationCount"];
    return metric || a.candidate.turnCount - b.candidate.turnCount || a.candidate.algorithm.localeCompare(b.candidate.algorithm);
  });
  const shortest = sorted.reduce<CandidateRow | undefined>((best, row) => !best || row.candidate.turnCount < best.candidate.turnCount ? row : best, undefined);
  const priorities = new Set([
    shortest?.candidate.algorithm, selected, sorted.find(row => !row.point)?.candidate.algorithm, ...pareto.extremeAlgorithms,
    ...sorted.map(row => row.candidate.algorithm),
  ].filter(Boolean));
  const keep = new Set([...priorities].slice(0, 10));
  const shown = expanded || sorted.length <= 10 ? sorted : sorted.filter(row => keep.has(row.candidate.algorithm));
  const best = comparison?.bestKnownLength ?? (result.candidates.length ? Math.min(...result.candidates.map(candidate => candidate.turnCount)) : null);
  const total = comparison ? comparison.comparableCount + comparison.unsupportedCount : result.candidates.length;
  const turns = localize(fixedFrame ? "copy.status.physical" : "copy.status.normalized");

  return <section className="solver-panel results-panel" data-testid="substep-results" aria-labelledby="results-title">
    <div className="panel-heading">
      <h2 id="results-title"><Text id="ui.searchResults" /></h2>
      <p role="status">{progress && comparison?.phase === "exploration" ? localize("copy.status.tradeoff") : localize(`copy.status.${result.status}`)}
        {result.timedOut && result.status === "optimal" && ` · ${localize("copy.status.extraTimeout")}`}
        {result.provenLength !== null && ` · ${localize("copy.status.length", {n: result.provenLength})}`}</p>
    </div>
    <dl className="search-result-summary">
      <div><dt><Text id="ui.provenShortest" /></dt><dd>{result.provenLength === null ? best === null ? <Text id="ui.unproven" /> : localize("copy.status.best", {n: best}) : `${result.provenLength} ${turns}`}</dd></div>
      <div><dt><Text id="ui.retained" /></dt><dd>{localize("copy.status.count", {n: total})}</dd></div>
      <div><dt><Text id="ui.elapsedBudget" /></dt><dd>{(result.elapsedMs / 1000).toFixed(2)} / {budget / 1000}{" "}<Text id="ui.seconds" /></dd></div>
      {result.exploredDepth !== undefined && <div><dt><Text id="local.exploredDepth" /></dt><dd>{result.exploredDepth}</dd></div>}
      <div><dt><Text id="ui.displayModel" /></dt><dd>{activeProfile}</dd></div>
    </dl>
    <p className="small-note"><Text id="ui.proofScope" />{" "}{scope} · {turns}</p>
    <details className="input-context-help"><summary><Text id="guide.comparison" /></summary>
      <p><Text id="guide.comparison.proof" /></p>
      <p><Text id="guide.comparison.pareto" /></p>
    </details>
    {comparison && <p className="small-note">{localize("copy.status.archive", {comparable: comparison.comparableCount, incomplete: comparison.unsupportedCount, limit: comparison.turnLimit, extra: comparison.extraTurns, depth: comparison.depthLimit})}</p>}
    {(result.status === "time-limit" || result.status === "no-solution") && <p className="small-note"><Text id="ui.noExistenceProof" /></p>}
    {reclassified && <p role="status" className="solver-note" data-testid="retained-reanalysis">
      {pending ? <Text id="ui.reanalyzing" /> : localize("copy.status.reanalyzed", {comparable: pareto.comparableCount, incomplete: rows.length - pareto.comparableCount})}
      {" "}<Text id="ui.reanalysisNotice" /></p>}
    {!pending && rows.length > 0 && <>
      <p className="small-note">{localize("copy.status.displayed", {comparable: pareto.comparableCount, incomplete: rows.length - pareto.comparableCount})}</p>
      {!progress && <TradeoffPlot rows={plotRows} axes={axes} experimental={experimental}
        turnLabel={fixedFrame ? "Physical turns" : undefined} nondominated={pareto.nondominated} selected={selected} onSelect={onSelect} />}
      <div className="candidate-settings">
        <label><Text id="ui.sort" />{" "}<select value={activeSort} onChange={event => setSort(event.target.value)}>
          <option value="turnCount"><Text id="ui.turnCount" /></option><option value="actionCount"><Text id="ui.actionCount" /></option><option value="rotationCount"><Text id="ui.rotationCount" /></option>
          {axes.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {!progress && <label><input type="checkbox" checked={frontOnly} onChange={event => setFrontOnly(event.target.checked)} />{" "}<Text id="ui.frontOnly" /></label>}
        {sorted.length > shown.length || expanded ? <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Text id="ui.representatives" /> : localize("copy.status.showAll", {n: sorted.length})}
        </button> : null}
      </div>
    </>}
    {result.candidates.length > 0 && <div className="candidate-list" aria-busy={pending || undefined}>
      <table role="table" aria-label={localize("ui.retained")}>
        <thead role="rowgroup"><tr role="row"><th scope="col"><Text id="ui.algorithm" /></th><th scope="col"><Text id="ui.turnCount" /></th><th scope="col"><Text id="ui.compare" /></th><th scope="col"><Text id="ui.operation" /></th></tr></thead>
        <tbody role="rowgroup">{(pending ? result.candidates.slice(0, 10).map(candidate => ({ candidate, point: null, analysis: candidate.analysis })) : shown).map(row => {
          const { candidate, point } = row;
          return <tr role="row" key={candidate.algorithm} data-selected={candidate.algorithm === selected}>
            <th role="rowheader" scope="row"><code>{candidate.algorithm}</code>{candidate.auf && <small className="candidate-auf">AUF {candidate.auf}</small>}</th>
            <td role="cell" className="candidate-turns">{candidate.turnCount}<span>{" "}<Text id="ui.turns" /></span></td>
            <td role="cell" className="candidate-eligibility"><span className="comparison-chip" data-comparable={!!point}>{pending ? <Text id="ui.reanalysisPending" /> : point ? pareto.nondominated.has(candidate.algorithm) ? <Text id="ui.nondominated" /> : <Text id="ui.comparable" /> : <Text id="ui.incompleteEstimate" />}</span>
              {!pending && details(row, axes)}</td>
            <td role="cell"><CandidateActions candidate={candidate} fixedFrame={fixedFrame} save={onSave} selected={candidate.algorithm === selected} select={() => onSelect(candidate)} /></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </section>;
}
