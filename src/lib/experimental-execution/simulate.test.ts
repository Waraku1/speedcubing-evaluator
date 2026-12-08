import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { replayExecution, selectFrame } from "../cfop-solver/substep-frame";
import { analyzeSubstep } from "../cfop-solver/substep-analysis";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "../cfop-solver/substep-reference-model";
import { executionComparisonPoint } from "../cfop-solver/substep-comparison";
import { parseExecutionAlgorithm, parseExecutionMove } from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";
import { executionProfileV1, type SolvingFrameV1 } from "./contracts";
import { analyzeExecutionV1 } from "./simulate";

const selected = selectFrame(SOLVED_STATE, "D", "F");
const frame: SolvingFrameV1 = { down: "D", front: "F", colors: selected.frameColors };

function simulate(algorithm: string, grip: Parameters<typeof executionProfileV1>[1] = "neutral", hand: "left" | "right" = "right") {
  return analyzeExecutionV1(replayExecution(SOLVED_STATE, parseExecutionAlgorithm(algorithm)), frame, executionProfileV1(hand, grip), true);
}

function values(result: ReturnType<typeof simulate>) {
  const totals = result.observations;
  return [totals.fingerEngagements.value, totals.gripChanges.value, totals.rotationMagnitude.value, totals.preparationBreaks.value];
}

describe("stateful experimental execution v1", () => {
  it("chooses a different technique for the same move when a compatible grip can be reused", () => {
    const leftGrip = simulate("R R' U2", "left-anchor");
    const rightGrip = simulate("R R' U2", "right-anchor");
    expect(leftGrip.trace.transitions.map(step => step.technique?.id)).toEqual(["r-right-drive", "r-right-drive", "u-right-flick"]);
    expect(rightGrip.trace.transitions.map(step => step.technique?.id)).toEqual(["r-left-assist", "r-left-assist", "u-left-flick"]);
    expect(leftGrip.trace.transitions[0].before.fingerRoles.L_THUMB).toBe("supporting");
    expect(leftGrip.trace.transitions[0].after.fingerRoles.R_MIDDLE).toBe("acting");
    expect(rightGrip.trace.transitions[0].after.availableFingers).not.toContain("R_THUMB");
    expect(values(leftGrip)).toEqual([5, 0, 0, 0]);
    expect(values(rightGrip)).toEqual([3, 0, 0, 0]);
    expect(simulate("F'", "neutral", "left").trace.transitions[0].technique?.id).toBe("f-left-access");
  });

  it("has deterministic, linked intermediate states for the real Sune algorithm", () => {
    const sune = "R U R' U R U2 R'";
    const neutral = simulate(sune);
    const anchored = simulate(sune, "right-anchor");
    expect(simulate(sune)).toEqual(neutral);
    expect(neutral.trace.initial).toMatchObject({ grip: "neutral", readiness: "ready", activeHand: null, evidence: "MODEL_ASSUMPTION" });
    expect(neutral.trace.transitions[0].events).toContainEqual({ kind: "grip-change", from: "neutral", to: "left-anchor" });
    expect(neutral.trace.transitions.every(step => step.after.grip === "left-anchor")).toBe(true);
    expect(anchored.trace.transitions.every(step => step.after.grip === "right-anchor")).toBe(true);
    for (const [index, step] of neutral.trace.transitions.entries()) {
      expect(step.before).toBe(index === 0 ? neutral.trace.initial : neutral.trace.transitions[index - 1].after);
    }
    expect(values(neutral)).toEqual([11, 1, 0, 0]);
    expect(values(anchored)).toEqual([7, 0, 0, 0]);
    expect(executionComparisonPoint(7, neutral)?.identity).not.toBe(executionComparisonPoint(7, anchored)?.identity);
  });

  it("counts repeating events without saturating state variables or multiplying half-turn participation", () => {
    const long = simulate("F L ".repeat(100));
    expect(values(long)).toEqual([300, 300, 0, 100]);
    expect(long.trace.transitions.at(-1)?.after.grip).toBe("right-anchor");
    expect(values(simulate("U2 U U'"))).toEqual([3, 1, 0, 0]);
    expect(values(simulate("F F' F2"))).toEqual([3, 6, 0, 3]);
  });

  it("reports unknown techniques and propagates uncertainty through grip-dependent observations", () => {
    const result = simulate("B F z2");
    expect(result.unknownTechniques).toEqual(["B"]);
    expect(result.modeledActions).toBe(2);
    expect(result.trace.transitions[0].after).toMatchObject({ grip: "UNKNOWN", availableFingers: null, readiness: "UNKNOWN" });
    expect(result.trace.transitions[1].observations.gripChanges.value).toBeNull();
    expect(result.trace.transitions[1].observations.preparationBreaks.value).toBeNull();
    expect(result.trace.transitions[2].observations.fingerEngagements).toEqual({ status: "UNKNOWN", value: null });
    expect(values(result)).toEqual([null, null, 2, null]);
    expect(executionComparisonPoint(2, result)).toBeNull();
  });

  it("uses verified physical centers in a non-default frame and counts only explicit rotations", () => {
    const chosen = selectFrame(SOLVED_STATE, "R", "F");
    const frame = { down: "R", front: "F", colors: chosen.frameColors } as const;
    const moves = parseExecutionAlgorithm("Rw x2 y'");
    const replay = replayExecution(chosen.state, moves);
    const analysis = analyzeExecutionV1(replay, frame, executionProfileV1(), true);
    expect(replay.playback.at(-1)).toBe(new Cube().move("r x2 y'").asString());
    const [wide, halfRotation, quarterRotation] = analysis.trace.transitions;
    expect(wide.before.physicalOrientation[3]).toBe("R");
    expect(wide.after.physicalOrientation).not.toEqual(wide.before.physicalOrientation);
    expect(wide.observations.rotationMagnitude.value).toBe(0);
    expect(wide.events.filter(event => event.kind === "finger-engagement")).toHaveLength(2);
    expect(halfRotation.events.find(event => event.kind === "rotation")).toMatchObject({ quarterTurns: 2 });
    expect(quarterRotation.events.find(event => event.kind === "rotation")).toMatchObject({ quarterTurns: 1 });
    expect(quarterRotation.after.physicalOrientation).not.toEqual(quarterRotation.before.physicalOrientation);
    expect(values(analysis)).toEqual([6, 6, 3, 3]);
  });

  it("physically replays 54 tokens with 27 full, three partial and 24 unsupported model cases", () => {
    let comparable = 0;
    let partial = 0;
    let unsupported = 0;
    for (const family of ["U", "D", "R", "L", "F", "B", "M", "E", "S", "Uw", "Dw", "Rw", "Lw", "Fw", "Bw", "x", "y", "z"]) {
      for (const suffix of ["", "'", "2"]) {
        const move = parseExecutionMove(family + suffix);
        const result = simulate(move);
        expect(result.trace.transitions).toHaveLength(1);
        if (executionComparisonPoint(1, result)) comparable++;
        else if (result.modeledActions) partial++;
        else unsupported++;
      }
    }
    expect([comparable, partial, unsupported]).toEqual([27, 3, 24]);
  });

  it("leaves the legacy slice profile and numerical observations unchanged", () => {
    const moves = parseExecutionAlgorithm("M2 U M2 U2 M2 U M2");
    const prior = analyzeSubstep(moves, EXPERIMENTAL_SLICE_PROFILE_V1);
    simulate(moves.join(" "));
    expect(analyzeSubstep(moves, EXPERIMENTAL_SLICE_PROFILE_V1)).toEqual(prior);
    expect(prior).toMatchObject({ status: "demand", experimentalProfile: "slice-demand-v1" });
    if (prior.status === "demand") expect(Object.values(prior.totals).map(value => Number(value.toFixed(2)))).toEqual([3.84, 1.4, 0, 0.7]);
  });
});
