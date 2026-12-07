import { EvaluatorPipeline } from "../evaluator/pipeline/EvaluatorPipeline";
import { createInitialHumanState } from "../evaluator/transition/HumanStateFactory";
import { generateTransitions } from "../evaluator/transition/TransitionGenerator";
import { isSliceExecutionMove } from "../evaluator/transition/ExecutionMove";
import type { SliceExecutionProfile } from "../evaluator/physics/SliceExecutionProfile";
import type { CandidateAnalysis, SearchMove } from "./substep-types";

export function analyzeSubstep(
  moves: readonly SearchMove[],
  sliceProfile?: SliceExecutionProfile,
): CandidateAnalysis {
  const slices = moves.filter(isSliceExecutionMove);
  if (slices.length && !sliceProfile) return { status: "unsupported", moves: [...new Set(slices)] };

  const { vectors } = new EvaluatorPipeline().advanceToDemand(
    generateTransitions(createInitialHumanState(), moves, sliceProfile),
  );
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
