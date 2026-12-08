import { CUBE_FACES } from "../cube/executionNotation";
import type { ExperimentalSummaryV1, SolvingFrameV1 } from "../experimental-execution/contracts";
import { comparisonObjectives, type ComparisonPoint } from "./substep-pareto";
import type { CandidateAnalysis } from "./substep-types";

export function legacyComparisonIdentity(frame: SolvingFrameV1, sliceDemand: boolean) {
  return JSON.stringify(["legacy-reference", "initial-human-state-v1", sliceDemand ? "slice-demand-v1" : "outer-only",
    frame.down, frame.front, CUBE_FACES.map(face => frame.colors[face])]);
}

export function legacyComparisonPoint(turnCount: number, analysis: CandidateAnalysis, identity: string): ComparisonPoint | null {
  const objectives = comparisonObjectives(turnCount, analysis);
  return objectives ? { identity, objectives } : null;
}

export function executionComparisonPoint(turnCount: number, summary: ExperimentalSummaryV1): ComparisonPoint | null {
  const { fingerEngagements, gripChanges, rotationMagnitude, preparationBreaks } = summary.observations;
  if (fingerEngagements.value === null || gripChanges.value === null ||
    rotationMagnitude.value === null || preparationBreaks.value === null) return null;
  return { identity: summary.comparisonIdentity,
    objectives: [turnCount, fingerEngagements.value, gripChanges.value, rotationMagnitude.value, preparationBreaks.value] };
}
