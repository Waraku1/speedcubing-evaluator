import type { ExecutionMove } from "./ExecutionMove";
import type { SliceExecutionProfile } from "../physics/SliceExecutionProfile";

import { HumanState } from "../state/HumanState";

import { Transition } from "./Transition";

import { applyMovePhysics }
from "../physics/TransitionPhysics";

export function generateTransitions<TMove extends ExecutionMove>(
  initialState: HumanState,
  moves: readonly TMove[],
  sliceProfile?: SliceExecutionProfile,
): Transition<TMove>[] {
  const transitions: Transition<TMove>[] = [];

  let current =
    initialState;

  for (const move of moves) {
    const next =
      applyMovePhysics(
        current,
        move,
        sliceProfile,
      );

    transitions.push({
      before: current,

      move,

      after: next,
    });

    current = next;
  }

  return transitions;
}