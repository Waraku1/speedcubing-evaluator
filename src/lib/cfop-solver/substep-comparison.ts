import { isCoverage, type CoverageProfile } from "@/lib/experimental-execution/coverage";
import { MODEL_21, identity21, type Profile21, type Summary21 } from "../experimental-execution/v2_1/contracts";
import { CUBE_FACES } from "../cube/executionNotation";
import { MODEL_V2, profileIdentityV2, type ProfileV2, type SummaryV2 } from "../experimental-execution/v2/contracts";
import { profileIdentityV1 } from "../experimental-execution/simulate";
import type { ExecutionProfileV1, ExperimentalSummaryV1, SolvingFrameV1 } from "../experimental-execution/contracts";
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

export function executionComparisonPointV2(turnCount: number, summary: SummaryV2): ComparisonPoint | null {
  const { driveEngagements, gripChanges, rotationMagnitude, preparationEvents } = summary.observations;
  if (driveEngagements.value === null || gripChanges.value === null ||
    rotationMagnitude.value === null || preparationEvents.value === null) return null;
  return { identity: summary.comparisonIdentity,
    objectives: [turnCount, driveEngagements.value, gripChanges.value, rotationMagnitude.value, preparationEvents.value] };
}

export function executionComparisonPoint21(turnCount: number, summary: Summary21): ComparisonPoint | null {
  const { driveEvents, gripChanges, rotationMagnitude, preparationEvents } = summary.observations;
  if (driveEvents.value === null || gripChanges.value === null ||
    rotationMagnitude.value === null || preparationEvents.value === null) return null;
  return { identity: summary.comparisonIdentity,
    objectives: [turnCount, driveEvents.value, gripChanges.value, rotationMagnitude.value, preparationEvents.value] };
}

export function executionProfileIdentity(profile: ExecutionProfileV1 | ProfileV2 | Profile21 | CoverageProfile) {
  if (isCoverage(profile)) return profile.model;
  if (profile.model === MODEL_21) return identity21(profile);
  return profile.model === MODEL_V2 ? profileIdentityV2(profile) : profileIdentityV1(profile);
}

export function scopeComparison(point: ComparisonPoint | null, scope: string | undefined): ComparisonPoint | null {
  return point && scope ? { ...point, identity: JSON.stringify([scope, point.identity]) } : point;
}
