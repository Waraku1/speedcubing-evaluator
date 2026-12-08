"use client";

import Link from "next/link";
import { useState } from "react";
import { isSliceMove } from "@/lib/cube/executionNotation";
import type { SavedAlgorithm } from "@/lib/algorithm-library/algorithmLibrary";
import type { ReferenceDemandVector } from "@/lib/cfop-solver/substep-reference-model";
import type { CandidateAnalysis, SubstepCandidate, SubstepResult } from "@/lib/cfop-solver/substep-types";

const metrics: { key: keyof ReferenceDemandVector; label: string }[] = [
  { key: "fingerDemand", label: "Finger" },
  { key: "gripDemand", label: "Grip" },
  { key: "orientationDemand", label: "Orientation" },
  { key: "continuityDemand", label: "Continuity" },
];

const statuses: Record<SubstepResult["status"], string> = {
  searching: "探索中",
  "already-complete": "目標達成済み · 手順なし",
  optimal: "Optimal · 正規化ターン数",
  "best-found": "Best Found",
  "time-limit": "Time Limit Reached",
  "no-solution": "No Solution Found Within Budget",
};

type SortKey = "turnCount" | "actionCount" | "rotationCount" | keyof ReferenceDemandVector;

type AnalyzedCandidate = { candidate: SubstepCandidate; analysis: CandidateAnalysis };

function sortedCandidates(rows: AnalyzedCandidate[], field: SortKey) {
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
  result, selected, cancelled, sliceAnalyses, experimentalSliceDemand, onExperimentalSliceDemandChange, onSelect, onSave,
}: {
  result: SubstepResult;
  selected: string | null;
  cancelled: boolean;
  sliceAnalyses: ReadonlyMap<string, CandidateAnalysis>;
  experimentalSliceDemand: boolean;
  onExperimentalSliceDemandChange: (enabled: boolean) => void;
  onSelect: (candidate: SubstepCandidate) => void;
  onSave: (candidate: SubstepCandidate) => Promise<{ entry: SavedAlgorithm; duplicate: boolean }>;
}) {
  const [sort, setSort] = useState<SortKey>("turnCount");
  const [copyStatus, setCopyStatus] = useState("");
  const [saveFeedback, setSaveFeedback] = useState<{ text: string; id?: string } | null>(null);
  const candidates = sortedCandidates(result.candidates.map(candidate => ({
    candidate,
    analysis: sliceAnalyses.get(candidate.algorithm) ?? candidate.analysis,
  })), sort);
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
        {cancelled ? "探索をキャンセルしました" : statuses[result.status]}
        {result.provenLength !== null && ` · 最短 ${result.provenLength} ターン`}
        {!cancelled && result.timedOut && result.status === "optimal" && " · 候補の追加探索は時間上限に到達"}
        {` · ${result.candidates.length} 件 · ${(result.elapsedMs / 1000).toFixed(2)} 秒`}
      </p>
    </div></div>
    {candidates.length > 0 && <>
      <p className="small-note">Finger、Grip、Orientation、Continuity は候補比較用のモデル参考推定です。DomainDemandV1 とは別の指標です。</p>
      <p className="small-note">候補はすべて再生検証済みです。最短証明は正規化ターン数に適用されます。回転を含む候補は限定的な実行例です。</p>
      <div className="candidate-settings">
        <div className="slice-demand-option">
          <label><input type="checkbox" checked={experimentalSliceDemand} aria-describedby="slice-demand-help"
            onChange={event => onExperimentalSliceDemandChange(event.target.checked)} /> Experimental Slice Demand</label>
          <small id="slice-demand-help" className="small-note">M/E/S は未校正の slice-demand-v1 で推定します。</small>
        </div>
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
          <tbody>{candidates.map(({ candidate, analysis }) => <tr key={candidate.algorithm}>
            <th scope="row">
              <code>{candidate.algorithm}</code>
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
      <p role="status" aria-live="polite">{copyStatus}</p>
      {saveFeedback && <p role={saveFeedback.id ? "status" : "alert"} lang="en">
        {saveFeedback.text} {saveFeedback.id && <Link href={`/library#${saveFeedback.id}`}>Open in Library</Link>}
      </p>}
    </>}
  </section>;
}
