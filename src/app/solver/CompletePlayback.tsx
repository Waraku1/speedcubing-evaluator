"use client";

import { useMemo, useRef, useState } from "react";
import { useLocale } from "@/components/i18n/Locale";
import { LocalSave } from "@/components/library/LocalSave";
import { newSolutionRecord, newSegmentRecord } from "@/lib/local-library/records";
import { VerifiedPlayback } from "@/components/playback/VerifiedPlayback";
import { CaseDetail, caseName } from "./CaseDetail";
import { type CompleteCandidate, type WorkbenchGoal, type WorkbenchResult } from "./cfop-playback";

import { originalPlan, directedPlan, type ExecutionPlan } from "./execution-plan";
import { continuousAnalysis, segmentTotals, type Profile } from "./execution-analysis";
import { executionCounts } from "@/lib/cube/executionNotation";
import { summarizePareto } from "@/lib/cfop-solver/substep-pareto";
import { compareKnown, preferenceScores } from "@/lib/ui/preferenceRanking";
import { CoverageTrace, MethodExecutionControls, useMethodExecution, executionSettingsLabel } from "@/components/experimental-execution/MethodExecution";
import { DemandDetails } from "./substep-results";
import { ExecutionTracePanel } from "@/components/experimental-execution/ExecutionModelPanel";
import { ExecutionTraceV2Panel } from "@/components/experimental-execution/ExecutionModelV2Panel";
import { ExecutionTrace21Panel } from "@/components/experimental-execution/ExecutionModel21Panel";
import { QuickGuide } from "@/components/help/QuickGuide";

type Analysis = ReturnType<typeof continuousAnalysis>;
const format = (value: number | null) => value === null ? "UNKNOWN" : Number(value.toFixed(3));

function SegmentAnalysis({plan,index,analysis,profile}: {
  plan:ExecutionPlan; index:number; analysis:Analysis; profile:Profile;
}) {
  const row = plan.segments[index];
  const isolated = useMemo(() => continuousAnalysis({
    moves:row.moves, playback:plan.playback.slice(row.start,row.end+1),
  },profile),[row,plan,profile]);
  const continuous = segmentTotals(analysis,row.start,row.end);
  const practice = segmentTotals(isolated);
  return <div className="candidate-table">
    <p>{executionSettingsLabel(profile,false)}</p>
    <table><thead><tr><th>Metric</th><th>Continuous</th><th>Isolated</th></tr></thead>
      <tbody>{analysis.axes.map(({label},i) => <tr key={label}>
        <th>{label}</th><td>{format(continuous[i])}</td><td>{format(practice[i])}</td>
      </tr>)}</tbody></table>
  </div>;
}

export function CandidatePlayback({ candidate, goal, saved, plan = originalPlan(candidate), profile, analysis }: {
  candidate: CompleteCandidate; goal: WorkbenchGoal; saved?: boolean;
  plan?: ExecutionPlan; profile?:Profile; analysis?: Analysis;
}) {
  const savedOptions = useMethodExecution();
  if (saved) profile = savedOptions.profile;
  const savedAnalysis = useMemo(() => saved ? continuousAnalysis(plan,profile) : undefined,[saved,plan,profile]);
  analysis ??= savedAnalysis;
  const [traceOpen,setTraceOpen] = useState(false);
  const [inspect,setInspect] = useState<number>();
  const [position, seek] = useState(0);
  const [jumpedTo, setJumpedTo] = useState<number>();
  const [segment, setSegment] = useState<{ start: number; end: number; playing: boolean }>();
  const { t } = useLocale();
  const panel = useRef<HTMLElement>(null);
  function start(index: number, end?: number) {
    panel.current?.focus({preventScroll:true});
    panel.current?.scrollIntoView({block:"start"});
    seek(index);
    setJumpedTo(index);
    setSegment(end === undefined ? { start: 0, end: plan.moves.length, playing: false } : { start: index, end, playing: true });
  }
  const atSelectedStart = jumpedTo === position && plan.segments.some(item => item.start === position && item.end > position);
  return <>
    <section ref={panel} tabIndex={-1} className="solver-panel" aria-label={t("playback.title")}>
      <div className="panel-heading"><h2>{t("playback.title")}</h2><p>{t("solve.goal", { goal: goal.toUpperCase() })}</p></div>
      <h3>{plan.variant ? "Y variant · Restored frame" : "Original"} · {candidate.ordinal}</h3>
      <VerifiedPlayback states={plan.playback} moves={plan.moves} fixedFrame={plan.variant} position={position} seek={seek} segment={segment}
        tokenGroups={plan.segments.map(row => ({ label: row.slot ? `${row.phase.toUpperCase()} · ${row.slot}` : row.phase.toUpperCase(), start: row.start, end: row.end }))} />
      {saved && <MethodExecutionControls options={savedOptions} allowSlices={false} />}
      {analysis && <details className="selected-analysis" onToggle={event => setTraceOpen(event.currentTarget.open)}>
        <summary>{t("solve.trace")} · Continuous</summary>
        <p>{t("solve.analysisNote")}</p>
        {traceOpen && ("trace" in analysis ? <CoverageTrace analysis={analysis} position={position} /> : "v21" in analysis ? <ExecutionTrace21Panel result={analysis.v21} position={position} />
          : "v2" in analysis ? <ExecutionTraceV2Panel result={analysis.v2} position={position} />
          : "v1" in analysis ? <ExecutionTracePanel result={analysis.v1} position={position} />
          : <DemandDetails candidate={plan} analysis={analysis.legacy} />)}
      </details>}
      {!saved && !plan.variant && <LocalSave label="local.saveCandidate" create={() => newSolutionRecord(candidate.initialState, goal,
        candidate.moves, `CFOP · ${goal.toUpperCase()} · ${candidate.htm} HTM`, "browser", candidate.source)} />}
    </section>
    <section className="solver-panel">
      <div className="panel-heading"><h2>{t("solve.timeline")}</h2><QuickGuide topic="segments" /></div>
      <ol className="cfop-segments">
        {Array.from(new Set(plan.segments.map(row => row.phase)),phase => <li key={phase} className="phase-block">
          <h3>{phase.toUpperCase()} {phase === "f2l" && candidate.solvedOrder.join(" → ")}</h3>
          <ol>{plan.segments.map((row, index) => {
          if (row.phase !== phase) return null;
          const current = row.start < row.end && (atSelectedStart ? position === row.start : position > row.start && position <= row.end);
          return <li key={index} aria-current={current ? "step" : undefined} data-start={row.start} data-end={row.end} data-testid="cfop-segment">
            <div className="segment-header">
              <strong>{row.phase.toUpperCase()} {row.slot}</strong>
              <span>{row.moves.length ? t("solve.range", { first: row.start + 1, last: row.end }) : t("solve.noMoves")}</span>
              <span>{row.htm} HTM · {row.qtm} QTM</span>
            </div>
            {row.moves.length > 0 && <>
              <code className="all-moves">{row.moves.join(" ")}</code>
              <div className="playback-toolbar">
                <button type="button" onClick={() => { start(row.start); setInspect(index); }}>{t("solve.jump")}</button>
                <button type="button" onClick={() => { start(row.start, row.end); setInspect(index); }}>{t("solve.segment")}</button>
                <button type="button" aria-expanded={inspect === index} onClick={() => setInspect(inspect === index ? undefined : index)}>Analysis</button>
                <LocalSave key={JSON.stringify(profile)} label="execution.save" create={() => newSegmentRecord(plan,index,goal,profile)} />
              </div>
              {inspect === index && <SegmentAnalysis plan={plan} index={index} profile={profile}
                analysis={analysis ?? continuousAnalysis(plan,profile)} />}
            </>}
            {(row.classification || row.technique || row.sourceIds.length > 0) && <details><summary>Case · Original</summary>
            {row.classification && <CaseDetail state={candidate.segments[index].stateBefore} classification={row.classification} />}
            {row.intermediate && <button type="button" onClick={() => start(row.intermediate!.index)}>
              {t("solve.intermediate", { index: row.intermediate.index, case: caseName(row.intermediate.classification, t) })}</button>}
            {row.technique && <p>{t("solve.techniqueTitle")} · {row.technique.endsWith("-weighted-fallback") && <>{t("solve.weightedFallback")} · </>}<code>{row.technique}</code></p>}
            {row.sourceIds.length > 0 && <p>{t("solve.sourceIds")} · <code>{row.sourceIds.join(", ")}</code></p>}
            </details>}
          </li>;
        })}</ol>
        </li>)}
      </ol>
    </section>
    <section className="solver-panel">
      <div className="panel-heading"><h2>{t("solve.groupMoves")}</h2></div>
      <code className="all-moves" data-testid="moves-display">{plan.moves.join(" ") || t("solve.noMoves")}</code>
    </section>
  </>;
}

export function CompletePlayback({ result }: { result: WorkbenchResult }) {
  const [order,setOrder] = useState("htm");
  const [descending,setDescending] = useState(false);
  const [selected,setSelected] = useState(() => "original/" + result.candidates[0].id);
  const [variants,setVariants] = useState(false);
  const [weights,setWeights] = useState([1,1,1,1,1]);
  const options = useMethodExecution();
  const {profile} = options;
  const {t} = useLocale();
  const plans = useMemo(() => result.candidates.flatMap(parent => {
    const base = originalPlan(parent);
    const alternative = variants && directedPlan(parent);
    return alternative ? [base,alternative] : [base];
  }),[result.candidates,variants]);
  const rows = useMemo(() => plans.map(plan => {
    const analysis = continuousAnalysis(plan,profile);
    const counts = executionCounts(plan.moves);
    const values = [plan.parent.htm,plan.parent.qtm,counts.turnCount,counts.actionCount,
      counts.rotationCount,...segmentTotals(analysis)];
    return {plan,analysis,values,algorithm:plan.id};
  }),[plans,profile]);
  const chosen = rows.find(row => row.plan.id === selected) ?? rows[0];
  const {plan} = chosen;
  const labels = ["HTM","QTM","Turns","Actions","Rotations",...chosen.analysis.axes.map(axis => axis.label)];
  const channels = ["Turns",...labels.slice(5)];
  const point = (row:typeof chosen) => row.analysis.point;
  const scores = preferenceScores(rows,point,weights);
  const front = summarizePareto(rows,point).nondominated;
  const preference = order === "preference";
  const keys = labels.map((label,index) => index < 2 ? label.toLowerCase() : String(index));
  function rank(row:typeof chosen) {
    if (preference) return scores?.scores.get(row) ?? null;
    if (order === "pareto") return point(row) ? Number(!front.has(row.algorithm)) : null;
    if (order === "generation") return row.plan.parent.ordinal;
    return row.values[keys.indexOf(order)];
  }
  const ordered = [...rows].sort((a,b) => compareKnown(rank(a),rank(b),descending) ||
    a.plan.parent.htm - b.plan.parent.htm || a.plan.parent.qtm - b.plan.parent.qtm ||
    a.plan.parent.ordinal - b.plan.parent.ordinal || Number(a.plan.variant) - Number(b.plan.variant));
  return <div data-testid="solve-result">
    <section className="solver-panel">
      <div className="panel-heading"><h2>Candidate Comparison · {rows.length}</h2>
        <QuickGuide topic="execution" /></div>
      {result.pending && <p role="status">{t("local.findingAlternatives")}</p>}
      {result.cancelled && <p role="status">{t("copy.status.cancelled")}</p>}
      {result.fallback && <p role="status">{t("local.saveFailure")}</p>}
      <div className="execution-controls">
        <button type="button" disabled={variants || !plan.moves.length} onClick={() => setVariants(true)}>Generate Y variants</button>
        <MethodExecutionControls options={options} allowSlices={false} />
        <label>Sort by <select aria-label={t("execution.sort")} value={order}
          onChange={event => {setOrder(event.target.value); setDescending(false);}}>
          {labels.map((label,index) => <option key={label} value={keys[index]}>{index === 0 ? "Shortest · HTM" : label}</option>)}
          <option value="generation">Generation order</option>
          <option value="pareto">Pareto</option><option value="preference">Preference Score</option>
        </select></label>
        <label>Direction <select aria-label={t("execution.order")} value={descending ? "descending" : "ascending"}
          onChange={event => setDescending(event.target.value === "descending")}>
          <option value="ascending">Ascending</option><option value="descending">Descending</option>
        </select></label>
      </div>
      {preference && <div className="execution-controls">
        <p>{t("execution.preference",{count:scores?.scores.size ?? 0})}</p>
        {channels.map((label,index) => <label key={label}>{label}
          <input type="number" min="0" step="any" value={Number.isFinite(weights[index]) ? weights[index] : ""}
            onChange={event => setWeights(weights.map((weight,i) => i === index ? event.target.valueAsNumber : weight))} />
        </label>)}
        {!scores && <p role="alert">{t("execution.invalid")}</p>}
      </div>}
      <p className="small-note">{t("execution.continuous")}</p>
      <div className="candidate-scroll" tabIndex={0} role="region" aria-label={t("execution.region")}>
        <table className="comparison-grid execution-table" aria-label={t("execution.table")}>
          <thead><tr><th scope="col">Candidate</th>
            {(preference || order === "pareto") && <th>{preference ? "Score" : "Pareto"}</th>}
            {labels.map((label,index) => <th key={label} scope="col"
              aria-sort={order === keys[index] ? (descending ? "descending" : "ascending") : undefined}>
              <button type="button" onClick={() => {
                setDescending(order === keys[index] && !descending);
                setOrder(keys[index]);
              }}>{label}</button></th>)}
          </tr></thead>
          <tbody>{ordered.map(row => <tr key={row.plan.id} data-selected={chosen === row}>
            <th scope="row">
              <button type="button" aria-pressed={chosen === row} onClick={() => setSelected(row.plan.id)}
                data-testid={row.plan.variant ? "execution-variant" : "complete-candidate"}>
                {row.plan.variant ? "Y variant" : "Original"} · {row.plan.parent.ordinal}
              </button>
              <small>{row.plan.parent.solvedOrder.join(" → ")}</small>
              <details><summary>Notation</summary><code>{row.plan.moves.join(" ") || t("solve.noMoves")}</code>
                <p>{t(`solve.strategy.${row.plan.parent.strategy}`)} · {t("solve.verified")}</p></details>
            </th>
            {preference && <td>{format(scores?.scores.get(row) ?? null)}</td>}
            {order === "pareto" && <td>{!point(row) ? "UNKNOWN" : front.has(row.algorithm) ? "Front" : "Dominated"}</td>}
            {row.values.map((value,i) => <td key={i}>{format(value)}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>
    <div>
      <CandidatePlayback key={plan.id} candidate={plan.parent} plan={plan} goal={result.goal}
        profile={profile} analysis={chosen.analysis} />
    </div>
  </div>;
}
