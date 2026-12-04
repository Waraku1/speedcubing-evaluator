import type { ExecutionMove } from "../transition/ExecutionMove";
import type { SliceExecutionProfile } from "./SliceExecutionProfile";

import { HumanState } from "../state/HumanState";

import { extractActionDemand }
from "./ActionDemandExtractor";

import { mapDemandToEffect }
from "./ActionDemandMapper";

import { reduceHumanState }
from "./HumanStateReducer";

export function applyMovePhysics(
  state: HumanState,
  move: ExecutionMove,
  sliceProfile?: SliceExecutionProfile,
): HumanState {
  const demand =
    extractActionDemand(move, sliceProfile);

  const effect =
    mapDemandToEffect(
      demand
    );

  return reduceHumanState(
    state,
    effect
  );
}