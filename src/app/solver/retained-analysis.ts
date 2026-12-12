"use client";

import { coverageAnalysis, isCoverage } from "@/lib/experimental-execution/coverage";
import { useEffect, useMemo, useState } from "react";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "@/lib/cfop-solver/substep-reference-model";
import { executionComparisonPoint, executionComparisonPoint21, executionComparisonPointV2, executionProfileIdentity, legacyComparisonIdentity, legacyComparisonPoint, scopeComparison } from "@/lib/cfop-solver/substep-comparison";
import type { SubstepCandidate, SubstepRequest, SubstepResult } from "@/lib/cfop-solver/substep-types";
import type { SolvingFrameV1 } from "@/lib/experimental-execution/contracts";
import { analyzeExecutionV1 } from "@/lib/experimental-execution/simulate";
import { MODEL_V2 } from "@/lib/experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "@/lib/experimental-execution/v2/simulate";
import { MODEL_21 } from "@/lib/experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "@/lib/experimental-execution/v2_1/simulate";
import type { CandidateRow } from "./substep-tradeoff-plot";

export type AnalysisSettings = { profile: SubstepRequest["executionProfile"]; sliceDemand: boolean };
export function analysisIdentity(settings: AnalysisSettings) {
  return settings.profile ? executionProfileIdentity(settings.profile) : `legacy/${settings.sliceDemand}`;
}

export function candidateRow(candidate: SubstepCandidate, frame: SolvingFrameV1, scope: string | undefined,
  { profile, sliceDemand }: AnalysisSettings): CandidateRow {
  const { turnCount } = candidate;
  const sliceProfile = sliceDemand && !profile ? EXPERIMENTAL_SLICE_PROFILE_V1 : undefined;
  if (isCoverage(profile)) {
    const {point,values} = coverageAnalysis(candidate,frame,profile);
    return {candidate,analysis:candidate.analysis,values,point:scopeComparison(point,scope)};
  }
  if (profile?.model === MODEL_21) {
    const execution21 = candidate.execution21 && executionProfileIdentity(candidate.execution21.profile) === executionProfileIdentity(profile)
      ? candidate.execution21 : analyzeExecution21(candidate, frame, profile);
    return { candidate, analysis: candidate.analysis, execution21, point: scopeComparison(executionComparisonPoint21(turnCount, execution21), scope) };
  }
  if (profile?.model === MODEL_V2) {
    const executionV2 = candidate.executionV2 && executionProfileIdentity(candidate.executionV2.profile) === executionProfileIdentity(profile)
      ? candidate.executionV2 : analyzeExecutionV2(candidate, frame, profile);
    return { candidate, analysis: candidate.analysis, executionV2, point: scopeComparison(executionComparisonPointV2(turnCount, executionV2), scope) };
  }
  if (profile) {
    const execution = candidate.execution && executionProfileIdentity(candidate.execution.profile) === executionProfileIdentity(profile)
      ? candidate.execution : analyzeExecutionV1(candidate, frame, profile);
    return { candidate, analysis: candidate.analysis, execution, point: scopeComparison(executionComparisonPoint(turnCount, execution), scope) };
  }
  const analysis = analyzeSubstep(candidate.moves, sliceProfile);
  const identity = legacyComparisonIdentity(frame, Boolean(sliceProfile));
  return { candidate, analysis, point: scopeComparison(legacyComparisonPoint(turnCount, analysis, identity), scope) };
}

export function useRetainedAnalysis(result: SubstepResult | null, frame: SolvingFrameV1 | null, settings: AnalysisSettings,
  searched: AnalysisSettings | null) {
  const { profile, sliceDemand } = settings;
  const reclassified = Boolean(result && searched && analysisIdentity(searched) !== analysisIdentity(settings));
  const job = useMemo(() => result && frame ? { result, frame, settings: { profile, sliceDemand } } : null,
    [result, frame, profile, sliceDemand]);
  const [batch, setBatch] = useState<{ job: typeof job; rows: CandidateRow[] } | null>(null);

  useEffect(() => {
    if (!job || !reclassified || !job.result.candidates.length) return;
    let cursor = 0;
    let timeout: ReturnType<typeof setTimeout>;
    const rows: CandidateRow[] = [];
    const run = () => {
      const finish = Math.min(cursor + 4, job.result.candidates.length);
      for (; cursor < finish; cursor++) rows.push(candidateRow(job.result.candidates[cursor], job.frame, job.result.goalScope, job.settings));
      if (cursor < job.result.candidates.length) timeout = setTimeout(run, 0);
      else setBatch({ job, rows });
    };
    timeout = setTimeout(run, 0);
    return () => clearTimeout(timeout);
  }, [job, reclassified]);

  const immediate = useMemo(() => job && !reclassified ? job.result.candidates.map(candidate =>
    candidateRow(candidate, job.frame, job.result.goalScope, job.settings)) : [], [job, reclassified]);
  const ready = Boolean(batch && batch.job === job);
  return { rows: reclassified ? ready ? batch!.rows : [] : immediate, reclassified,
    pending: reclassified && !ready && Boolean(job?.result.candidates.length) };
}
