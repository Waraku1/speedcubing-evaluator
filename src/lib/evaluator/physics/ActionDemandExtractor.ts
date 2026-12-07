import { executionFace, type ExecutionMove } from "../transition/ExecutionMove";
import type { SliceExecutionProfile } from "./SliceExecutionProfile";

import { ActionDemand }
from "./ActionDemand";

export function extractActionDemand(
  move: ExecutionMove,
  sliceProfile?: SliceExecutionProfile,
): ActionDemand {
  const face = executionFace(move);

  switch (face) {
    case "U":
      return {
        fingerLoad: 0.8,
        gripLoad: 0.1,
        orientationLoad: 0,
        continuityLoad: 0.1,
      };

    case "D":
      return {
        fingerLoad: 1.2,
        gripLoad: 0.3,
        orientationLoad: 0.2,
        continuityLoad: 0.3,
      };

    case "R":
      return {
        fingerLoad: 1,
        gripLoad: 0.1,
        orientationLoad: 0,
        continuityLoad: 0.1,
      };

    case "L":
      return {
        fingerLoad: 1.2,
        gripLoad: 0.3,
        orientationLoad: 0.2,
        continuityLoad: 0.3,
      };

    case "F":
      return {
        fingerLoad: 1.5,
        gripLoad: 1,
        orientationLoad: 0.5,
        continuityLoad: 0.8,
      };

    case "B":
      return {
        fingerLoad: 2,
        gripLoad: 1.5,
        orientationLoad: 1,
        continuityLoad: 1.2,
      };

    case "M":
    case "E":
    case "S":
      if (!sliceProfile) throw new Error(`Experimental Slice Demand is required for ${move}.`);
      return { ...sliceProfile.loads[face] };
  }
}
