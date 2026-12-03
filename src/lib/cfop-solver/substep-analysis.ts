import { EvaluatorPipeline } from "../evaluator/pipeline/EvaluatorPipeline";
import { createInitialHumanState } from "../evaluator/transition/HumanStateFactory";
import { generateTransitions } from "../evaluator/transition/TransitionGenerator";
import type { Move } from "../cube/moves";
import type { CandidateAnalysis, SearchMove, SliceMove } from "./substep-types";

function isSlice(move: SearchMove): move is SliceMove {
  return /^[MES]/.test(move);
}

export function analyzeSubstep(moves: SearchMove[]): CandidateAnalysis {
  const slices = moves.filter(isSlice);
  // The existing action model only defines outer turns. Its generic default
  // must never be used as an execution model for a slice.
  if (slices.length) return { status: "unsupported", moves: [...new Set(slices)] };

  const { vectors } = new EvaluatorPipeline().advanceToDemand(
    generateTransitions(createInitialHumanState(), moves as Move[]),
  );
  const totals = vectors.reduce((total, vector) => ({
    fingerDemand: total.fingerDemand + vector.fingerDemand,
    gripDemand: total.gripDemand + vector.gripDemand,
    orientationDemand: total.orientationDemand + vector.orientationDemand,
    continuityDemand: total.continuityDemand + vector.continuityDemand,
  }), { fingerDemand: 0, gripDemand: 0, orientationDemand: 0, continuityDemand: 0 });
  return { status: "demand", totals, vectors };
}
