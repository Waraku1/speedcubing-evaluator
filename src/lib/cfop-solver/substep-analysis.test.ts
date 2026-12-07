import { describe, expect, it } from "vitest";
import { EvaluatorPipeline } from "../evaluator/pipeline/EvaluatorPipeline";
import { EXPERIMENTAL_SLICE_PROFILE_V1 as profile } from "../evaluator/physics/SliceExecutionProfile";
import type { SliceExecutionMove } from "../evaluator/transition/ExecutionMove";
import { createInitialHumanState } from "../evaluator/transition/HumanStateFactory";
import { generateTransitions } from "../evaluator/transition/TransitionGenerator";
import type { DemandVector } from "../evaluator/demand/DemandVector";
import { analyzeSubstep } from "./substep-analysis";

const hPerm = ["M2", "U", "M2", "U2", "M2", "U", "M2"] as const;

function values(vector: DemandVector) {
  return [vector.fingerDemand, vector.gripDemand, vector.orientationDemand, vector.continuityDemand]
    .map(value => Number(value.toFixed(12)));
}

describe("slice execution Demand", () => {
  const variants: readonly (readonly [SliceExecutionMove, number[]])[] = [
    ["M", [0.6, 0.2, 0, 0.1]], ["M'", [0.6, 0.2, 0, 0.1]], ["M2", [0.6, 0.2, 0, 0.1]],
    ["E", [1.2, 3, 0.1, 1]], ["E'", [1.2, 3, 0.1, 1]], ["E2", [1.2, 3, 0.1, 1]],
    ["S", [0.9, 2, 0.05, 0.8]], ["S'", [0.9, 2, 0.05, 0.8]], ["S2", [0.9, 2, 0.05, 0.8]],
  ];

  it.each(variants)("preserves %s as one experimental action with finite Demand", (move, expected) => {
    const transitions = generateTransitions(createInitialHumanState(), [move], profile);
    expect(transitions.map(transition => transition.move)).toEqual([move]);
    const { vectors } = new EvaluatorPipeline().advanceToDemand(transitions);
    expect(vectors.map(values)).toEqual([expected]);
  });

  it("carries Human State forward through mixed actions", () => {
    const moves = ["R", "M2", "E'", "U", "S2"] as const;
    const initial = createInitialHumanState();
    const transitions = generateTransitions(initial, moves, profile);
    expect(transitions.map(transition => transition.move)).toEqual(moves);
    expect(transitions[0].before).toBe(initial);
    for (let index = 1; index < transitions.length; index++) {
      expect(transitions[index].before).toBe(transitions[index - 1].after);
    }
    expect(initial.grip.leftContactCount).toBe(3);
    const { vectors } = new EvaluatorPipeline().advanceToDemand(transitions);
    expect(vectors.map(values)).toEqual([
      [0.6, 0.2, 0, 0.1], [0.6, 0.2, 0, 0.1], [1.2, 3, 0.1, 0.8],
      [0.48, 0.2, 0, 0], [0.9, 0.4, 0.05, 0],
    ]);
  });

  it("preserves the baseline outer-turn vectors in both modes", () => {
    const moves = ["U2", "R'", "D", "L2", "F'", "B"] as const;
    const result = analyzeSubstep(moves);
    expect(analyzeSubstep(moves, profile)).toEqual(result);
    if (result.status !== "demand") throw new Error("Expected outer-turn Demand");
    // Captured from the baseline with all six faces and a saturated Human State.
    expect(result.vectors.map(values)).toEqual([
      [0.48, 0.2, 0, 0.1], [0.6, 0.2, 0, 0.1], [0.72, 0.6, 0.02, 0.3],
      [0.72, 0.6, 0.02, 0.3], [0.9, 2, 0.05, 0.2], [1.2, 0.4, 0.1, 0],
    ]);
    expect(values(result.totals)).toEqual([4.62, 4, 0.19, 1]);
  });

  it("reports four totals for seven H-perm actions only with the experimental profile", () => {
    expect(analyzeSubstep(hPerm)).toEqual({ status: "unsupported", moves: ["M2"] });
    expect(() => generateTransitions(createInitialHumanState(), hPerm)).toThrow("Experimental Slice Demand");
    const result = analyzeSubstep(hPerm, profile);
    if (result.status !== "demand") throw new Error("Expected experimental Demand");
    expect(result.experimentalProfile).toBe("slice-demand-v1");
    expect(result.vectors).toHaveLength(7);
    expect(values(result.totals)).toEqual([3.84, 1.4, 0, 0.7]);
  });

  it("uses the explicitly supplied profile", () => {
    const result = analyzeSubstep(["M2", "U"], {
      version: "test",
      loads: { ...profile.loads, M: { ...profile.loads.M, fingerLoad: 2 } },
    });
    if (result.status !== "demand") throw new Error("Expected experimental Demand");
    expect(result.experimentalProfile).toBe("test");
    expect(values(result.totals)).toEqual([1.68, 0.4, 0, 0.2]);
  });

  it.each(["M3", "E\n", "S2'", "m", "R2'", "Rw", "x", ""])("rejects invalid execution notation %j", (move) => {
    expect(() => {
      // @ts-expect-error Deliberately pass runtime input outside the execution notation type.
      generateTransitions(createInitialHumanState(), [move], profile);
    }).toThrow("Unsupported execution move");
    expect(() => {
      // @ts-expect-error Invalid notation must fail even when an otherwise valid slice is present.
      analyzeSubstep(["M", move]);
    }).toThrow("Unsupported execution move");
  });
});
