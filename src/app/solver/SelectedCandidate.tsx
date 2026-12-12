"use client";

import { VerifiedPlayback } from "@/components/playback/VerifiedPlayback";
import { Text, useLocale } from "@/components/i18n/Locale";
import { MethodExecutionTrace } from "@/components/experimental-execution/MethodExecution";
import type { SubstepCandidate, SubstepRequest } from "@/lib/cfop-solver/substep-types";
import type { SolvingFrameV1 } from "@/lib/experimental-execution/contracts";
import { CandidateActions, type SaveCandidate } from "./candidate-actions";
import { QuickGuide } from "@/components/help/QuickGuide";
import { DemandDetails } from "./substep-results";

export function focusCandidatePanel() {
  requestAnimationFrame(() => document.getElementById("selected-candidate")?.focus());
}

export function SelectedCandidate({ candidate, frame, profile, position, seek, goal, save, next, fixedFrame }: {
  candidate: SubstepCandidate; frame: SolvingFrameV1; profile: SubstepRequest["executionProfile"];
  position: number; seek: (position: number) => void; goal?: string; save?: SaveCandidate;
  next?: { label: string; action: () => void }; fixedFrame?: boolean;
}) {
  const { t } = useLocale();
  return <section id="selected-candidate" tabIndex={-1} className="solver-panel selected-candidate" aria-labelledby="selected-title">
    <div className="panel-heading">
      <span className="verified-badge"><Text id="solve.verified" /></span>
      <h2 id="selected-title"><Text id="solve.selected" /></h2>
      <p>{goal ? t("solve.goal", {goal}) + " · " : ""}{candidate.turnCount} HTM</p>
    </div>
    <QuickGuide topic="playback" />
    <code className="all-moves">{candidate.algorithm}</code>
    <VerifiedPlayback key={`playback:${candidate.algorithm}`} moves={candidate.moves} states={candidate.playback} frame={frame.colors}
      position={position} seek={seek} fixedFrame={fixedFrame} />
    <CandidateActions key={`actions:${candidate.algorithm}`} candidate={candidate} fixedFrame={fixedFrame} save={save} />
    {next && <button className="continue-button" type="button" onClick={next.action}>{next.label}</button>}
    <details className="selected-analysis" open={Boolean(profile) || undefined}>
      <summary><Text id="solve.trace" /></summary>
      <p className="small-note"><Text id="solve.analysisNote" /></p>
      <p>{t("solve.traceStep", {index: position})}{position > 0 && ` · ${candidate.moves[position - 1]}`}</p>
      <MethodExecutionTrace replay={candidate} frame={frame} profile={profile} position={position} />
      <details className="demand-details" open={!profile || undefined}><summary>Legacy Reference Model の詳細</summary>
        <DemandDetails candidate={candidate} analysis={candidate.analysis} />
      </details>
    </details>
  </section>;
}
