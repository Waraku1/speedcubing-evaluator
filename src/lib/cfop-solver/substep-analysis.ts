import { createInitialHumanState } from "../evaluator/transition/HumanStateFactory";
import { extractReferenceDemand, generateReferenceTransitions, isSliceExecutionMove, type SliceExecutionProfile } from "./substep-reference-model";
import type { CandidateAnalysis, SearchMove } from "./substep-types";

export function analyzeSubstep(
  moves: readonly SearchMove[],
  sliceProfile?: SliceExecutionProfile,
): CandidateAnalysis {
  const slices = moves.filter(isSliceExecutionMove);
  if (slices.length && !sliceProfile) return { status: "unsupported", moves: [...new Set(slices)] };

  const vectors = generateReferenceTransitions(createInitialHumanState(), moves, sliceProfile)
    .map(extractReferenceDemand);
  const totals = vectors.reduce((total, vector) => ({
    fingerDemand: total.fingerDemand + vector.fingerDemand,
    gripDemand: total.gripDemand + vector.gripDemand,
    orientationDemand: total.orientationDemand + vector.orientationDemand,
    continuityDemand: total.continuityDemand + vector.continuityDemand,
  }), { fingerDemand: 0, gripDemand: 0, orientationDemand: 0, continuityDemand: 0 });
  const experimentalProfile = slices.length ? sliceProfile?.version : undefined;
  return experimentalProfile === undefined
    ? { status: "demand", totals, vectors }
    : { status: "demand", totals, vectors, experimentalProfile };
}
