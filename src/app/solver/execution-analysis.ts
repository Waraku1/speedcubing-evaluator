import { coverageAnalysis, isCoverage } from "@/lib/experimental-execution/coverage";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { executionComparisonPoint, executionComparisonPoint21, executionComparisonPointV2,
  legacyComparisonIdentity, legacyComparisonPoint } from "@/lib/cfop-solver/substep-comparison";
import { REFERENCE_OBJECTIVES, type ComparisonPoint } from "@/lib/cfop-solver/substep-pareto";
import type { SubstepRequest } from "@/lib/cfop-solver/substep-types";
import { executionCounts, type ExecutionMove } from "@/lib/cube/executionNotation";
import { fixedFrame } from "@/lib/goal-search/physical";
import { EVENT_OBJECTIVES } from "@/lib/experimental-execution/contracts";
import { analyzeExecutionV1 } from "@/lib/experimental-execution/simulate";
import { MODEL_V2, V2_OBJECTIVES } from "@/lib/experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "@/lib/experimental-execution/v2/simulate";
import { MODEL_21, V21_OBJECTIVES } from "@/lib/experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "@/lib/experimental-execution/v2_1/simulate";

export type Profile = SubstepRequest["executionProfile"];
type Replay = {moves:readonly ExecutionMove[]; playback:readonly string[]};
type Axis = {key:string; label:string};
type Step = { observations: Readonly<Record<string, {value:number|null}>> };
const frame = fixedFrame("D","F");

function observations(axes:readonly Axis[], point:ComparisonPoint|null, steps: readonly Step[]) {
  return {axes, point, steps:steps.map(step => axes.map(axis => step.observations[axis.key].value))};
}

export function continuousAnalysis(replay: Replay, profile: Profile) {
  if (isCoverage(profile)) return coverageAnalysis(replay,frame,profile);
  const {turnCount} = executionCounts(replay.moves);
  if (profile?.model === MODEL_21) {
    const result = analyzeExecution21(replay,frame,profile,true);
    return {...observations(V21_OBJECTIVES,executionComparisonPoint21(turnCount,result),result.traces[0].steps), v21:result};
  }
  if (profile?.model === MODEL_V2) {
    const result = analyzeExecutionV2(replay,frame,profile,true);
    return {...observations(V2_OBJECTIVES,executionComparisonPointV2(turnCount,result),result.traces[0].steps), v2:result};
  }
  if (profile) {
    const result = analyzeExecutionV1(replay,frame,profile,true);
    return {...observations(EVENT_OBJECTIVES,executionComparisonPoint(turnCount,result),result.trace.transitions), v1:result};
  }
  const analysis = analyzeSubstep(replay.moves);
  return {legacy:analysis, axes:REFERENCE_OBJECTIVES, point:legacyComparisonPoint(turnCount,analysis,legacyComparisonIdentity(frame,false)),
    steps:analysis.status === "demand" ? analysis.vectors.map(vector => REFERENCE_OBJECTIVES.map(axis => vector[axis.key])) : null};
}

export function segmentTotals(analysis: ReturnType<typeof continuousAnalysis>, start = 0, end?: number) {
  const steps = analysis.steps?.slice(start,end);
  return analysis.axes.map((_,index) => {
    if (!steps) return null;
    let total = 0;
    for (const step of steps) {
      const value = step[index];
      if (value === null) return null;
      total += value;
    }
    return total;
  });
}
