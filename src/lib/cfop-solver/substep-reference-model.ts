import { extractActionDemand } from "../evaluator/physics/ActionDemandExtractor";
import { mapDemandToEffect } from "../evaluator/physics/ActionDemandMapper";
import { reduceHumanState } from "../evaluator/physics/HumanStateReducer";
import type { ActionDemand } from "../evaluator/physics/ActionDemand";
import type { HumanState } from "../evaluator/state/HumanState";
import type { SearchMove, SliceMove } from "./substep-types";

type SliceFace = "M" | "E" | "S";

export type SliceExecutionProfile = Readonly<{
  version: string;
  loads: Readonly<Record<SliceFace, Readonly<ActionDemand>>>;
}>;

// One uncalibrated reference load per action, shared by all three suffixes.
export const EXPERIMENTAL_SLICE_PROFILE_V1: SliceExecutionProfile = {
  version: "slice-demand-v1",
  loads: {
    M: { fingerLoad: 1, gripLoad: 0.1, orientationLoad: 0, continuityLoad: 0.1 },
    E: { fingerLoad: 2, gripLoad: 1.5, orientationLoad: 1, continuityLoad: 1.2 },
    S: { fingerLoad: 1.5, gripLoad: 1, orientationLoad: 0.5, continuityLoad: 0.8 },
  },
};

export type ReferenceDemandVector = {
  fingerDemand: number;
  gripDemand: number;
  orientationDemand: number;
  continuityDemand: number;
};

export function isSliceExecutionMove(move: SearchMove): move is SliceMove {
  const suffix = move.slice(1);
  if ((suffix === "" || suffix === "'" || suffix === "2") && move.length > 0) {
    switch (move[0]) {
      case "M": case "E": case "S": return true;
      case "U": case "R": case "F": case "D": case "L": case "B": return false;
    }
  }
  throw new Error(`Unsupported execution move: ${JSON.stringify(move)}`);
}

type ReferenceTransition = { before: HumanState; move: SearchMove; after: HumanState };

export function generateReferenceTransitions(
  initial: HumanState,
  moves: readonly SearchMove[],
  sliceProfile?: SliceExecutionProfile,
): ReferenceTransition[] {
  let before = initial;
  return moves.map(move => {
    let load: Readonly<ActionDemand>;
    if (isSliceExecutionMove(move)) {
      if (!sliceProfile) throw new Error(`Experimental Slice Demand is required for ${move}.`);
      const face: SliceFace = move.startsWith("M") ? "M" : move.startsWith("E") ? "E" : "S";
      load = sliceProfile.loads[face];
    } else {
      load = extractActionDemand(move);
    }
    const after = reduceHumanState(before, mapDemandToEffect(load));
    const transition = { before, move, after };
    before = after;
    return transition;
  });
}

export function extractReferenceDemand({ before, after }: ReferenceTransition): ReferenceDemandVector {
  const fatigue = after.fingers.fatigue;
  const fingers = Object.keys(fatigue) as (keyof typeof fatigue)[];
  return {
    fingerDemand: fingers.reduce((sum, finger) =>
      sum + Math.max(0, fatigue[finger] - before.fingers.fatigue[finger]), 0),
    gripDemand: Math.abs(before.grip.leftContactCount - after.grip.leftContactCount) +
      Math.abs(before.grip.rightContactCount - after.grip.rightContactCount),
    orientationDemand: Math.max(0, before.orientation.certainty - after.orientation.certainty),
    continuityDemand: Math.max(0, before.momentum.continuity - after.momentum.continuity),
  };
}
