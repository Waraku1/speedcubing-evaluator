"use client";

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

const statuses: Record<SubstepResult["status"], string> = {
  cancelled: "探索を中止しました。検証済みの候補は引き続き使えます。",
  searching: "探索中",
  "already-complete": "ゴール達成済み · 手順なし",
  optimal: "最短手順を証明済み",
  "best-found": "設定した範囲の探索が完了",
  "time-limit": "探索時間の上限に到達",
  "no-solution": "この予算と探索範囲では候補が見つかりませんでした",
};

export function DemandDetails({ candidate, analysis }: {
  candidate: SubstepCandidate; analysis: CandidateAnalysis;
}) {
  if (analysis.status === "unsupported") return <p>推定が未定義の手 · <code>{analysis.moves.join("、")}</code></p>;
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

function details(row: CandidateRow, axes: readonly Axis[]) {
  const { candidate, execution, executionV2, execution21, analysis, point } = row;
  const summary = execution21 ?? executionV2 ?? execution;
  const unsupported = summary?.unknownTechniques ?? (analysis.status === "unsupported" ? analysis.moves : []);
  return <details className="metric-details">
    <summary>内訳と参考値</summary>
    <p>外層 {candidate.outerCount} · Slice {candidate.sliceCount} · Wide {candidate.wideCount} · 回転 {candidate.rotationCount} · 動作 {candidate.actionCount}</p>
    {summary && <p>{summary.modeledActions}/{summary.actionCount} 動作をモデル化</p>}
    {axes.map(({ key, label }, index) => {
      const value = point?.objectives[index + 1] ??
        (summary?.observations as Readonly<Record<string, { value: number | null }>> | undefined)?.[key]?.value;
      return <small className="candidate-metric" key={key}>{label} · {value == null ? "Unknown" : Number(value.toFixed(3))}</small>;
    })}
    {unsupported.length > 0 && <small>モデルが未定義の手 · <code>{unsupported.join(" ")}</code></small>}
  </details>;
}

export function SubstepResults({ result, rows, selected, model, reclassified, pending, onSelect, onSave, fixedFrame = false,
  activeProfile, scope, budget,
}: {
  result: SubstepResult; selected: string | null; rows: CandidateRow[]; model: Model;
  reclassified: boolean; pending?: boolean; onSelect: (candidate: SubstepCandidate) => void; onSave: SaveCandidate;
  fixedFrame?: boolean; activeProfile: string; scope: string; budget: number;
}) {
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
  const turns = fixedFrame ? "物理ターン" : "正規化ターン";

  return <section className="solver-panel results-panel" data-testid="substep-results" aria-labelledby="results-title">
    <div className="panel-heading">
      <h2 id="results-title">探索結果</h2>
      <p role="status">{progress && comparison?.phase === "exploration" ? "トレードオフを探索中" : statuses[result.status]}
        {result.timedOut && result.status === "optimal" && " · 追加探索は時間上限に到達"}
        {result.provenLength !== null && ` · 最短 ${result.provenLength} ターン`}</p>
    </div>
    <dl className="search-result-summary">
      <div><dt>Proven shortest</dt><dd>{result.provenLength === null ? best === null ? "未証明" : `未証明 · 現時点 ${best}` : `${result.provenLength} ${turns}`}</dd></div>
      <div><dt>保持候補</dt><dd>{total} 件</dd></div>
      <div><dt>経過 / 予算</dt><dd>{(result.elapsedMs / 1000).toFixed(2)} / {budget / 1000} 秒</dd></div>
      <div><dt>表示モデル</dt><dd>{activeProfile}</dd></div>
    </dl>
    <p className="small-note">証明範囲 · {scope} · {turns}</p>
    {comparison && <p className="small-note">探索時の保持 · {comparison.comparableCount} 比較可能 / {comparison.unsupportedCount} 不完全 · 上限 {comparison.turnLimit} ターン（追加 +{comparison.extraTurns}、深さ {comparison.depthLimit}）</p>}
    {(result.status === "time-limit" || result.status === "no-solution") && <p className="small-note">この結果だけでは解の存在を判定できません。</p>}
    {reclassified && <p role="status" className="solver-note" data-testid="retained-reanalysis">
      {pending ? "保持候補を再分析中…" : `保持候補の再分析 · ${pareto.comparableCount} 件比較可能、${rows.length - pareto.comparableCount} 件不完全。`}
      {" "}新しい経路は探索していません。現在の条件で探索するには Re-search を選択してください。
    </p>}
    {!pending && rows.length > 0 && <>
      <p className="small-note">表示候補 · {pareto.comparableCount} 件比較可能 / {rows.length - pareto.comparableCount} 件不完全。各候補は目標への到達を再生で確認済みです。</p>
      {!progress && <TradeoffPlot rows={plotRows} axes={axes} experimental={experimental}
        turnLabel={fixedFrame ? "Physical turns" : undefined} nondominated={pareto.nondominated} selected={selected} onSelect={onSelect} />}
      <div className="candidate-settings">
        <label>並べ替え <select value={activeSort} onChange={event => setSort(event.target.value)}>
          <option value="turnCount">ターン数</option><option value="actionCount">動作数</option><option value="rotationCount">回転数</option>
          {axes.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        {!progress && <label><input type="checkbox" checked={frontOnly} onChange={event => setFrontOnly(event.target.checked)} /> 比較可能な候補は非支配のみ</label>}
        {sorted.length > shown.length || expanded ? <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "代表候補を表示" : `${sorted.length} 件すべて表示`}
        </button> : null}
      </div>
    </>}
    {result.candidates.length > 0 && <div className="candidate-list" aria-busy={pending || undefined}>
      <table role="table" aria-label="保持候補">
        <thead role="rowgroup"><tr role="row"><th scope="col">手順</th><th scope="col">ターン数</th><th scope="col">比較</th><th scope="col">操作</th></tr></thead>
        <tbody role="rowgroup">{(pending ? result.candidates.slice(0, 10).map(candidate => ({ candidate, point: null, analysis: candidate.analysis })) : shown).map(row => {
          const { candidate, point } = row;
          return <tr role="row" key={candidate.algorithm} data-selected={candidate.algorithm === selected}>
            <th role="rowheader" scope="row"><code>{candidate.algorithm}</code>{candidate.auf && <small className="candidate-auf">AUF {candidate.auf}</small>}</th>
            <td role="cell" className="candidate-turns">{candidate.turnCount}<span> ターン</span></td>
            <td role="cell" className="candidate-eligibility"><span className="comparison-chip" data-comparable={!!point}>{pending ? "再分析中" : point ? pareto.nondominated.has(candidate.algorithm) ? "非支配" : "比較可能" : "推定が不完全"}</span>
              {!pending && details(row, axes)}</td>
            <td role="cell"><CandidateActions candidate={candidate} fixedFrame={fixedFrame} save={onSave} selected={candidate.algorithm === selected} select={() => onSelect(candidate)} /></td>
          </tr>;
        })}</tbody>
      </table>
    </div>}
  </section>;
}
