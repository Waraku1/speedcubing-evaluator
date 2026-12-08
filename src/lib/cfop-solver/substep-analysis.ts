import { createInitialHumanState } from "../evaluator/transition/HumanStateFactory";
import { extractReferenceDemand, generateReferenceTransitions, type SliceExecutionProfile } from "./substep-reference-model";
import { isRotationMove, isSliceMove, isWideMove, parseExecutionMove, type ExecutionMove } from "../cube/executionNotation";
import type { CandidateAnalysis } from "./substep-types";

export function analyzeSubstep(
  moves: readonly ExecutionMove[],
  sliceProfile?: SliceExecutionProfile,
): CandidateAnalysis {
  const execution = moves.map(parseExecutionMove);
  const unsupported: Extract<CandidateAnalysis, { status: "unsupported" }>["moves"] = [];
  for (const move of execution) {
    if (isWideMove(move) || isRotationMove(move) || (isSliceMove(move) && !sliceProfile)) unsupported.push(move);
  }
  if (unsupported.length) return { status: "unsupported", moves: [...new Set(unsupported)] };

  const vectors = generateReferenceTransitions(createInitialHumanState(), execution, sliceProfile)
    .map(extractReferenceDemand);
  const totals = vectors.reduce((total, vector) => ({
    fingerDemand: total.fingerDemand + vector.fingerDemand,
    gripDemand: total.gripDemand + vector.gripDemand,
    orientationDemand: total.orientationDemand + vector.orientationDemand,
    continuityDemand: total.continuityDemand + vector.continuityDemand,
  }), { fingerDemand: 0, gripDemand: 0, orientationDemand: 0, continuityDemand: 0 });
  const experimentalProfile = execution.some(isSliceMove) ? sliceProfile?.version : undefined;
  return experimentalProfile === undefined
    ? { status: "demand", totals, vectors }
    : { status: "demand", totals, vectors, experimentalProfile };
}
