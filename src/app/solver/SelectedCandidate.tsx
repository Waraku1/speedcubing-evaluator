"use client";

import { CubeNet } from "@/components/cube/CubeNet";
import { MethodExecutionTrace } from "@/components/experimental-execution/MethodExecution";
import type { SubstepCandidate, SubstepRequest } from "@/lib/cfop-solver/substep-types";
import type { SolvingFrameV1 } from "@/lib/experimental-execution/contracts";
import { absoluteColors, centerKey } from "@/lib/goal-search/physical";
import { SOLVED_STATE } from "@/lib/cube/moves";
import { CandidateActions, type SaveCandidate } from "./candidate-actions";
import { PlaybackControls } from "./playback-controls";
import { DemandDetails } from "./substep-results";

export function focusCandidatePanel() {
  requestAnimationFrame(() => document.getElementById("selected-candidate")?.focus());
}

export function SelectedCandidate({ candidate, frame, profile, position, seek, goal, save, next, fixedFrame }: {
  candidate: SubstepCandidate; frame: SolvingFrameV1; profile: SubstepRequest["executionProfile"];
  position: number; seek: (position: number) => void; goal: string; save: SaveCandidate;
  next?: { label: string; action: () => void }; fixedFrame?: boolean;
}) {
  const state = candidate.playback[position] ?? candidate.playback[0];
  return <section id="selected-candidate" tabIndex={-1} className="solver-panel selected-candidate" aria-labelledby="selected-title">
    <div className="panel-heading">
      <span className="verified-badge">再生で検証済み</span>
      <h2 id="selected-title">選択した候補</h2>
      <p>検証ゴール · {goal} · {candidate.turnCount} ターン</p>
    </div>
    <code className="all-moves">{candidate.algorithm}</code>
    <div className="playback-panel">
      <CubeNet state={state || SOLVED_STATE} frame={frame.colors} label="選択した手順のキューブ再生" />
      <div>
        <p data-testid="current-step" role="status">{position === 0 ? "検証済みの開始状態" : `${position} / ${candidate.moves.length} · ${candidate.moves[position - 1]}`}</p>
        {fixedFrame && <p>物理センター · <code>{centerKey(absoluteColors(state, frame.colors))}</code></p>}
        <p className="state-code" data-testid="playback-facelets">{absoluteColors(state, frame.colors)}</p>
        <PlaybackControls position={position} length={candidate.moves.length} seek={seek} />
      </div>
    </div>
    <CandidateActions key={candidate.algorithm} candidate={candidate} fixedFrame={fixedFrame} save={save} />
    {next && <button className="continue-button" type="button" onClick={next.action}>{next.label}</button>}
    <details className="selected-analysis" open={Boolean(profile) || undefined}>
      <summary>実行モデルと根拠</summary>
      <p className="small-note">実験的な観測は、手技を仮定した参考値です。正規の DomainDemandV1 と区別しています。</p>
      <MethodExecutionTrace replay={candidate} frame={frame} profile={profile} />
      <details className="demand-details" open={!profile || undefined}><summary>Legacy Reference Model の詳細</summary>
        <DemandDetails candidate={candidate} analysis={candidate.analysis} />
      </details>
    </details>
  </section>;
}
