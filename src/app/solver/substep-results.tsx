"use client";
import { COST_AXES } from "@/lib/experimental-execution/coverage";
import { Text, useLocale } from "@/components/i18n/Locale";

import { useMemo, useState } from "react";
import { REFERENCE_OBJECTIVES as metrics, summarizePareto } from "@/lib/cfop-solver/substep-pareto";
import { TradeoffPlot, type CandidateRow } from "./substep-tradeoff-plot";
import { V21_OBJECTIVES } from "@/lib/experimental-execution/v2_1/contracts";
import { V2_OBJECTIVES } from "@/lib/experimental-execution/v2/contracts";
import { EVENT_OBJECTIVES } from "@/lib/experimental-execution/contracts";
import type { CandidateAnalysis, SubstepCandidate, SubstepResult } from "@/lib/cfop-solver/substep-types";
import { QuickGuide } from "@/components/help/QuickGuide";
import { compareKnown, preferenceScores } from "@/lib/ui/preferenceRanking";
import { CandidateActions, type SaveCandidate } from "./candidate-actions";

type Model = "legacy" | "stateful" | "v2" | "v2.1" | "cost" | "v2.2";
type Axis = { key: string; label: string };

export function DemandDetails({ candidate, analysis }: {
  candidate: {moves: Readonly<SubstepCandidate["moves"]>}; analysis: CandidateAnalysis;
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

const supplementary = [
  {key:"actionCount",label:"Actions"}, {key:"outerCount",label:"Outer"},
  {key:"sliceCount",label:"Slice"}, {key:"wideCount",label:"Wide"}, {key:"rotationCount",label:"Rotations"},
] as const;

function metricValue(row: CandidateRow, axes: readonly Axis[], key: string): number | null {
  if (key === "turnCount") return row.candidate.turnCount;
  const extra = supplementary.find(axis => axis.key === key);
  if (extra) return row.candidate[extra.key];
  const index = axes.findIndex(axis => axis.key === key);
  const summary = row.execution21 ?? row.executionV2 ?? row.execution;
  const observed = (summary?.observations as Readonly<Record<string, {value: number | null}>> | undefined)?.[key]?.value;
  return row.values?.[index] ?? row.point?.objectives[index + 1] ?? observed ?? null;
}

function details(row: CandidateRow, axes: readonly Axis[]) {
  const { candidate, execution, executionV2, execution21, analysis, point } = row;
  const summary = execution21 ?? executionV2 ?? execution;
  const unsupported = summary?.unknownTechniques ?? (!row.values && analysis.status === "unsupported" ? analysis.moves : []);
  return <details className="metric-details">
    <summary><Text id="ui.metricDetails" /></summary>
    <p><Text id="ui.outerJa" />{" "}{candidate.outerCount}{" "}<Text id="ui.sliceUnit" />{" "}{candidate.sliceCount}{" "}<Text id="ui.wideUnit" />{" "}{candidate.wideCount}{" "}<Text id="ui.rotationUnit" />{" "}{candidate.rotationCount}{" "}<Text id="ui.actionUnit" />{" "}{candidate.actionCount}</p>
    {summary && <p>{summary.modeledActions}/{summary.actionCount}{" "}<Text id="ui.modeledActions" /></p>}
    {axes.map(({ key, label }, index) => {
      const value = row.values?.[index] ?? point?.objectives[index + 1] ??
        (summary?.observations as Readonly<Record<string, { value: number | null }>> | undefined)?.[key]?.value;
      return <small className="candidate-metric" key={key}>{label} · {value == null ? <Text id="ui.unknownLabel" /> : Number(value.toFixed(3))}</small>;
    })}
    {unsupported.length > 0 && <small><Text id="ui.noModeledMoves" />{" "}<code>{unsupported.join(" ")}</code></small>}
  </details>;
}

export function SubstepResults({ result, rows, selected, model, reclassified, pending, onSelect, onSave, fixedFrame = false,
  activeProfile, scope, budget, analysisOnly = false,
}: {
  result: SubstepResult; selected: string | null; rows: CandidateRow[]; model: Model;
  reclassified: boolean; pending?: boolean; onSelect: (candidate: SubstepCandidate) => void; onSave?: SaveCandidate;
  fixedFrame?: boolean; analysisOnly?: boolean; activeProfile: string; scope: string; budget: number;
}) {
  const { t: localize } = useLocale();
  const [sort, setSort] = useState("turnCount");
  const [expanded, setExpanded] = useState(false);
  const [mode, setMode] = useState("shortest");
  const [descending, setDescending] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const [weights, setWeights] = useState(["1","1","1","1","1"]);
  const comparison = result.comparison;
  const experimental = model !== "legacy";
  const axes = model === "cost" ? COST_AXES : model === "v2.2" || model === "v2.1" ? V21_OBJECTIVES : model === "v2" ? V2_OBJECTIVES : experimental ? EVENT_OBJECTIVES : metrics;
  const columns = [{key:"turnCount",label:"Turns"}, ...axes, ...(showExtras ? supplementary : [])];
  const activeSort = columns.some(axis => axis.key === sort) ? sort : "turnCount";
  const pareto = useMemo(() => summarizePareto(rows.map(row => ({ ...row, algorithm: row.candidate.algorithm })), row => row.point), [rows]);
  const progress = result.status === "searching";
  const plotRows = mode === "pareto" ? rows.filter(row => !row.point || pareto.nondominated.has(row.candidate.algorithm)) : rows;
  const ranking = mode === "preference" ? preferenceScores(rows, row => row.point, weights.map(value => value.trim() === "" ? NaN : Number(value))) : null;
  const sorted = [...plotRows].sort((a,b) => {
    const order = mode === "preference" ? compareKnown(ranking?.scores.get(a) ?? null, ranking?.scores.get(b) ?? null, false) :
      compareKnown(metricValue(a, axes, activeSort), metricValue(b, axes, activeSort), descending);
    return order || a.candidate.turnCount - b.candidate.turnCount || a.candidate.algorithm.localeCompare(b.candidate.algorithm);
  });
  const ranked = mode === "preference" ? sorted.filter(row => ranking?.scores.has(row)) : sorted;
  const unranked = mode === "preference" ? sorted.filter(row => !ranking?.scores.has(row)) : [];
  const shown = expanded ? ranked : ranked.slice(0,10);
  function exportRanking() {
    if (!ranking) return;
    const snapshot = {
      schema: "aes-preference-v1", model: activeProfile, scope, comparisonIdentity: ranking.identity, provisional: progress,
      metrics: columns.slice(0,5).map(column => column.label), weights: ranking.weights,
      minimum: ranking.minimum, maximum: ranking.maximum,
      explanation: "Weighted min–max costs for compatible complete vectors. Lower is preferred. Constant channels have zero cost. Null means unranked. This is a model-based preference.",
      candidates: sorted.map(row => ({algorithm: row.candidate.algorithm, vectorIdentity: row.point?.identity, objectives: row.point?.objectives ?? null, score: ranking.scores.get(row) ?? null})),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], {type:"application/json"}));
    const link = document.createElement("a");
    link.href = url; link.download = "aes-preference.json"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }
  const best = comparison?.bestKnownLength ?? (result.candidates.length ? Math.min(...result.candidates.map(candidate => candidate.turnCount)) : null);
  const total = comparison ? comparison.comparableCount + comparison.unsupportedCount : result.candidates.length;
  const turns = localize(fixedFrame ? "copy.status.physical" : "copy.status.normalized");

  return <section className="solver-panel results-panel" data-testid="substep-results" aria-labelledby="results-title">
    <div className="panel-heading">
      <h2 id="results-title">{analysisOnly ? "Candidate Comparison" : <Text id="ui.searchResults" />}</h2>
      {!analysisOnly && <p role="status">{progress && comparison?.phase === "exploration" ? localize("copy.status.tradeoff") : localize(`copy.status.${result.status}`)}
        {result.timedOut && result.status === "optimal" && ` · ${localize("copy.status.extraTimeout")}`}
        {result.provenLength !== null && ` · ${localize("copy.status.length", {n: result.provenLength})}`}</p>}
    </div>
    {!analysisOnly && <><dl className="search-result-summary">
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
    </>}
    {!pending && rows.length > 0 && <>
      <QuickGuide topic="comparison" />
      <p className="small-note">{localize(analysisOnly ? "product.analysisDisplayed" : "copy.status.displayed",
        {comparable: pareto.comparableCount, incomplete: rows.length - pareto.comparableCount})}</p>
      <div className="candidate-settings">
        <label>Ranking <select aria-label="Ranking" value={mode} onChange={event => setMode(event.target.value)}>
          <option value="shortest">Shortest</option><option value="pareto">Pareto</option><option value="preference">Preference Score</option>
        </select></label>
        {mode !== "preference" && <>
          <label>Sort by <select aria-label="Sort by" value={activeSort} onChange={event => setSort(event.target.value)}>
            {columns.map(({key,label}) => <option key={key} value={key}>{label}</option>)}
          </select></label>
          <label>Direction <select aria-label="Direction" value={descending ? "descending" : "ascending"} onChange={event => setDescending(event.target.value === "descending")}>
            <option value="ascending">Ascending</option><option value="descending">Descending</option>
          </select></label>
        </>}
        <label><input type="checkbox" checked={showExtras} onChange={event => setShowExtras(event.target.checked)} /> Supplementary metrics</label>
        {ranked.length > 10 && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? <Text id="product.topTen" /> : localize("copy.status.showAll", {n: ranked.length})}
        </button>}
      </div>
      {mode === "preference" && <fieldset className="rank-weights">
        <legend>Experimental Preference Score</legend>
        <p><Text id="product.preferenceScope" /></p>
        {progress && <p role="status"><Text id="product.provisional" /></p>}
        <div className="candidate-settings">
          <button type="button" onClick={() => setWeights(["1","1","1","1","1"])}>Equal weights</button>
          <button type="button" onClick={() => setWeights(["4","1","1","1","1"])}>Fewer turns</button>
          <button type="button" onClick={() => setWeights(["1","2","2","2","2"])}>Execution metrics</button>
        </div>
        <div className="candidate-settings">{columns.slice(0,5).map(({key,label},index) => <label key={key}>{label}
          <input type="number" min={0} step="any" aria-label={`${label} weight`} value={weights[index]}
            onChange={event => setWeights(current => current.map((value,i) => i === index ? event.target.value : value))} />
        </label>)}</div>
        {!ranking && <p role="alert"><Text id="product.weightsInvalid" /></p>}
        <button type="button" disabled={!ranking?.scores.size} onClick={exportRanking}>Export ranking</button>
      </fieldset>}
    </>}
    {result.candidates.length > 0 && <div className="candidate-scroll" aria-busy={pending || undefined} tabIndex={0} role="region" aria-label="Candidate comparison">
      <table className="comparison-grid" aria-label={localize("ui.retained")}>
        <thead><tr><th scope="col">Algorithm</th>
          {columns.map(({key,label}) => <th scope="col" key={key} aria-sort={mode !== "preference" && activeSort === key ? (descending ? "descending" : "ascending") : undefined}>{label}</th>)}
          {mode === "preference" && <th scope="col">Preference Score</th>}
          <th scope="col">Status</th><th scope="col">Actions</th>
        </tr></thead>
        <tbody>
          {(pending ? result.candidates.slice(0,10).map(candidate => ({candidate, point:null, analysis:candidate.analysis})) :
            [...shown,...unranked]).map((row,index) => {
            const {candidate,point} = row;
            return <CandidateComparisonRow key={candidate.algorithm} row={row} selected={selected} columns={columns} axes={axes}
              group={mode === "preference" && unranked.length > 0 && index === shown.length}
              preference={mode === "preference"} score={ranking?.scores.get(row)} pending={pending} fixedFrame={fixedFrame}
              onSelect={onSelect} onSave={onSave} onFront={Boolean(point && pareto.nondominated.has(candidate.algorithm))} />;
          })}
        </tbody>
      </table>
    </div>}
    {!pending && !progress && rows.length > 0 && <details className="input-context-help">
      <summary>Trade-off plot</summary>
      <TradeoffPlot rows={plotRows} axes={axes} experimental={experimental}
        turnLabel={fixedFrame ? "Physical turns" : undefined} nondominated={pareto.nondominated} selected={selected} onSelect={onSelect} />
    </details>}
  </section>;
}

function CandidateComparisonRow({row, selected, columns, axes, group, preference, score, pending, fixedFrame, onSelect, onSave, onFront}: {
  row: CandidateRow; selected: string | null; columns: readonly Axis[]; axes: readonly Axis[]; group: boolean;
  preference: boolean; score: number | undefined; pending?: boolean; fixedFrame: boolean; onFront: boolean;
  onSelect: (candidate: SubstepCandidate) => void; onSave?: SaveCandidate;
}) {
  const {candidate,point} = row;
  return <>
    {group && <tr><th colSpan={columns.length + 4}><Text id="product.unranked" /></th></tr>}
    <tr data-selected={candidate.algorithm === selected}>
      <th scope="row"><code>{candidate.algorithm}</code>{candidate.auf && <small className="candidate-auf">AUF {candidate.auf}</small>}</th>
      {columns.map(({key}) => {
        const value = metricValue(row, axes, key);
        return <td key={key}>{value === null ? "UNKNOWN" : Number(value.toFixed(3))}</td>;
      })}
      {preference && <td>{score === undefined ? "—" : score.toFixed(3)}</td>}
      <td><span className="comparison-chip" data-comparable={!!point}>{pending ? <Text id="ui.reanalysisPending" /> :
        point ? onFront ? <Text id="ui.nondominated" /> : <Text id="ui.comparable" /> : <Text id="ui.incompleteEstimate" />}</span>
        {!pending && details(row, axes)}</td>
      <td><CandidateActions candidate={candidate} fixedFrame={fixedFrame} save={onSave}
        selected={candidate.algorithm === selected} select={() => onSelect(candidate)} /></td>
    </tr>
  </>;
}
