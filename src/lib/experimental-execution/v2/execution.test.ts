import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { replayExecution, selectFrame } from "../../cfop-solver/substep-frame";
import { parseExecutionAlgorithm, type ExecutionMove } from "../../cube/executionNotation";
import { SOLVED_STATE } from "../../cube/moves";
import { TECHNIQUES_V2, techniquesForV2 } from "./catalog";
import { BEAM_WIDTH_V2, DIGITS, OBSERVATION_CHANNELS_V2, profileV2, type AnalysisV2 } from "./contracts";
import { EVIDENCE_REGISTRY, INSTRUCTIONAL_SOURCES } from "./evidence";
import { analyzeExecutionV2 } from "./simulate";

const frame = { down: "D", front: "F", colors: selectFrame(SOLVED_STATE, "D", "F").frameColors } as const;
const hPerm = "M2 U M2 U2 M2 U M2";

function analyze(algorithm: string, profile = profileV2()) {
  return analyzeExecutionV2(replayExecution(SOLVED_STATE, parseExecutionAlgorithm(algorithm)), frame, profile, true);
}
const drives = (trace: AnalysisV2["traces"][number], step = 0) => trace.steps[step].events.filter(event => event.kind === "DRIVE");
const values = (observations: AnalysisV2["observations"]) => OBSERVATION_CHANNELS_V2.map(({ key }) => observations[key].value);

describe("instructional technique catalog and ten-finger traces", () => {
  it("grounds ten modeled digits without declaring unobserved fingers free", () => {
    const result = analyze("U", profileV2("right", "front-thumbs"));
    const { initial } = result.traces[0];
    expect(Object.keys(initial.fingers)).toEqual(DIGITS);
    expect(initial.fingers.L_THUMB.contact).toEqual({ value: "F", evidence: "SOURCE_DESCRIBED", claims: ["ollStart"] });
    expect(initial.fingers.R_THUMB.contact.value).toBe("F");
    for (const digit of DIGITS) expect(initial.fingers[digit].availability.value).toBeNull();
    expect(result.traces[0].claims).toContain("ollStart");
  });

  it("makes direction-specific assertions and maps every technique to public text", () => {
    expect(Object.keys(INSTRUCTIONAL_SOURCES)).toEqual(["CV-BASIC", "CV-ADVANCED", "JPERM-FINGERTRICKS"]);
    expect(TECHNIQUES_V2).toHaveLength(33);
    expect(new Set(TECHNIQUES_V2.map(technique => technique.token.value)).size).toBe(11);
    for (const technique of TECHNIQUES_V2) {
      expect(technique.token.evidence).toBe("SOURCE_DESCRIBED");
      expect(technique.grip.evidence).toBe("MODEL_ASSUMPTION");
      for (const claim of technique.claims) expect(EVIDENCE_REGISTRY[claim].techniqueIds).toContain(technique.id);
    }
    const firstDrive = (move: ExecutionMove, id: string) =>
      techniquesForV2(move).find(technique => technique.id === id)?.primitives.find(event => event.kind === "DRIVE");
    expect(firstDrive("U", "u-left-index-push")?.digits.value).toEqual(["L_INDEX"]);
    expect(firstDrive("U'", "up-right-index-push")?.digits.value).toEqual(["R_INDEX"]);
    expect(firstDrive("U'", "up-right-thumb-push")?.digits.value).toEqual(["R_THUMB"]);
    expect(firstDrive("D", "d-left-ring")?.digits.value).toEqual(["L_RING"]);
    expect(firstDrive("D'", "dp-right-ring")?.digits.value).toEqual(["R_RING"]);
    expect(firstDrive("M'", "mp-left-ring")?.digits.value).toEqual(["L_RING"]);
    expect(firstDrive("F'", "fp-left-thumb-front")?.digits.value).toEqual(["L_INDEX"]);
    const ring = techniquesForV2("U").find(technique => technique.id === "u-right-ring-pull")!;
    expect(ring.primitives[0].contact).toMatchObject({ value: "B", evidence: "SOURCE_DESCRIBED" });
    expect(techniquesForV2("U'").some(technique => technique.id === ring.id)).toBe(false);
  });

  it("distinguishes sequential double flicks, continuous and simultaneous drives", () => {
    const result = analyze("U2");
    const sequential = result.traces.find(trace => trace.id === "u2-right-double")!;
    expect(drives(sequential).map(event => [event.digits.value, event.turnUnits])).toEqual([[["R_INDEX"], 1], [["R_MIDDLE"], 1]]);
    expect(sequential.steps[0].events.some(event => event.kind === "RELEASE" && event.digits.value?.includes("R_MIDDLE"))).toBe(true);
    expect(sequential.steps[0].after.fingers.R_RING.availability.value).toBe("blocked");
    const continuous = result.traces.find(trace => trace.id === "u2-index-continuation")!;
    expect(drives(continuous).map(event => [event.digits.value, event.turnUnits])).toEqual([[["R_INDEX"], 2]]);
    expect(values(continuous.observations)).toEqual([1, 1, 0, null, null]);
    const push = techniquesForV2("U").find(technique => technique.id === "u-right-hand-push")!;
    expect(push.primitives.filter(item => item.kind === "DRIVE")).toHaveLength(1);
    expect(push.primitives[0].digits.value).toEqual(["R_INDEX", "R_MIDDLE", "R_RING"]);
  });

  it("preserves both D2 orders and the documented M2 support restrictions", () => {
    const d2 = analyze("D2");
    expect(d2.traces.map(trace => drives(trace).map(event => event.digits.value))).toEqual([
      [["L_LITTLE"], ["L_RING"]], [["L_RING"], ["L_LITTLE"]],
    ]);
    const m2 = analyze("M2");
    expect(m2.traces.map(trace => trace.id).sort()).toEqual(["m2-bilateral-ring", "m2-little-ring", "m2-ring-middle"]);
    const ringMiddle = m2.traces.find(trace => trace.id === "m2-ring-middle")!;
    expect(ringMiddle.steps[0].after.fingers.R_INDEX).toMatchObject({
      roles: { value: ["support"] }, availability: { value: "blocked" }, contact: { value: null },
    });
    expect(drives(ringMiddle).map(event => event.digits.value)).toEqual([["R_RING"], ["R_MIDDLE"]]);
    const bilateral = m2.traces.find(trace => trace.id === "m2-bilateral-ring")!;
    for (const digit of ["L_MIDDLE", "R_MIDDLE"] as const) {
      expect(bilateral.steps[0].after.fingers[digit]).toMatchObject({ availability: { value: "blocked" }, support: { value: null } });
    }
    const mixed = analyze("M2 M2");
    expect(mixed.traces.some(trace => trace.id === "m2-bilateral-ring/m2-ring-middle")).toBe(false);
    const front = analyze("F").traces.find(trace => trace.id === "f-thumb-drop")!;
    expect(front.steps[0].after.fingers.R_MIDDLE.contact.value).toBe("D");
    expect(front.steps[0].after.fingers.R_MIDDLE.roles.value).toContain("support");
    expect(front.steps[0].after.fingers.R_THUMB.roles.value).toContain("drive");
  });

  it("preserves verified parent-token geometry across the H-perm fixture", () => {
    const replay = replayExecution(SOLVED_STATE, parseExecutionAlgorithm(hPerm));
    expect(replay.finalState).not.toBe(SOLVED_STATE);
    const result = analyze(hPerm);
    for (const trace of result.traces) {
      const cube = new Cube();
      for (const [index, step] of trace.steps.entries()) {
        const prior = step.before.physicalCenters;
        expect(prior).toEqual(index === 0 ? trace.initial.physicalCenters : trace.steps[index - 1].after.physicalCenters);
        expect(step.events.every(event => event.parentToken === step.token)).toBe(true);
        const layers = drives(trace, index);
        for (const event of layers) cube.move(event.turnUnits === 2 ? step.token : step.token.replace(/2$/, ""));
        expect(cube.asString()).toBe(replay.playback[index + 1]);
      }
    }
    const rotated = analyze("Rw x2");
    expect(rotated.traces[0].steps[0].token).toBe("Rw");
    expect(rotated.traces[0].steps[0].events).toHaveLength(0);
    expect(rotated.traces[0].steps[1].events[0]).toMatchObject({ kind: "REORIENT", turnUnits: 2 });
    expect(rotated.observations.rotationMagnitude.value).toBe(2);
    expect(rotated.observations.driveEngagements.value).toBeNull();
  });

  it("keeps uncertainty and supported geometry separate and restores knowledge only explicitly", () => {
    const result = analyze("U B U2", profileV2("right", "unknown-grip"));
    const trace = result.traces[0];
    expect(trace.steps[0].observations.gripChanges.value).toBeNull();
    expect(trace.steps[1].after.fingers.R_INDEX.roles.value).toBeNull();
    expect(trace.steps[2].before.grip.value).toBeNull();
    expect(trace.steps[2].after.grip).toMatchObject({ value: "top", evidence: "MODEL_ASSUMPTION" });
    expect(result.observations.driveEngagements).toMatchObject({ value: null, knownActions: 2 });
    expect(result.observations.rotationMagnitude).toMatchObject({ value: 0, knownActions: 3, evidence: ["DERIVED_GEOMETRY"] });
  });

  it("returns bounded deterministic alternative histories and the same summary in budget mode", () => {
    const result = analyze(hPerm);
    expect(result.traces).toHaveLength(BEAM_WIDTH_V2);
    expect(new Set(result.traces.map(trace => trace.id)).size).toBe(BEAM_WIDTH_V2);
    expect(result.traces.some(trace => trace.id.includes("u2-index-continuation"))).toBe(true);
    expect(result.traces.some(trace => trace.id.includes("u2-right-double"))).toBe(true);
    expect(analyze(hPerm)).toEqual(result);
    const { traces, ...summary } = result;
    expect(analyzeExecutionV2(replayExecution(SOLVED_STATE, parseExecutionAlgorithm(hPerm)), frame, profileV2())).toEqual(summary);
    expect(traces[0].observations).toEqual(result.observations);
  });
});
