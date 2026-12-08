import { describe, expect, it } from "vitest";
import { diagnosticCoverage } from "../../../../scripts/experimental-execution-coverage";
import { replayExecution, selectFrame } from "../../cfop-solver/substep-frame";
import { parseExecutionAlgorithm } from "../../cube/executionNotation";
import { SOLVED_STATE } from "../../cube/moves";
import { techniques21 } from "./catalog";
import { profile21, type Profile21 } from "./contracts";
import { A_PERM_CONTEXT, EVIDENCE_21 } from "./evidence";
import { checkGrip21 } from "./grip";
import { analyzeExecution21 } from "./simulate";

const frame = { down: "D", front: "F", colors: selectFrame(SOLVED_STATE, "D", "F").frameColors } as const;
const replay = (algorithm: string) => replayExecution(SOLVED_STATE, parseExecutionAlgorithm(algorithm));
const analyze = (algorithm: string, profile: Profile21 = profile21()) => analyzeExecution21(replay(algorithm), frame, profile, true);

describe("evidence-grounded execution v2.1", () => {
  it.each([
    ["R", "R_THUMB", "R-bottom-edge", "left", "SOURCE_DESCRIBED"],
    ["R'", "R_THUMB", "F", "left", "SOURCE_DESCRIBED"],
    ["L'", "L_THUMB", "L-bottom-edge", "right", "MODEL_ASSUMPTION"],
    ["L", "L_THUMB", "F", "right", "MODEL_ASSUMPTION"],
  ] as const)("%s has a wrist drive and direction-specific starting contacts", (move, thumb, contact, support, provenance) => {
    const result = analyze(move);
    const events = result.traces[0].steps[0].events;
    expect(events.find(event => event.kind === "CONTACT" && event.digits.value?.includes(thumb))?.digits.evidence).toBe(provenance);
    const drive = events.find(event => event.kind === "DRIVE")!;
    expect(drive.mechanism).toMatchObject({ value: "WRIST_DRIVE", evidence: "SOURCE_DESCRIBED" });
    expect(drive.before.fingers[thumb].contact).toMatchObject({ value: contact, evidence: provenance });
    expect(drive.after.fingers[thumb].contact.value).toBeNull();
    expect(drive.invalidatedContacts).toContain(thumb);
    expect(drive.after.hands[support]).toMatchObject({ value: ["supporting"], evidence: provenance });
    expect(drive.supportDigits.value).toBeNull();
    expect(result.observations.driveEvents.value).toBe(1);
    expect(result.observations.fingerEngagements.value).toBeNull();
  });

  it.each([["R2", "R"], ["L2", "L"]] as const)("%s keeps two directions and both drive segmentations", (move, face) => {
    const result = analyze(move);
    expect(result.traces).toHaveLength(4);
    expect(analyze(move)).toEqual(result);
    for (const trace of result.traces) {
      const drives = trace.steps[0].events.filter(event => event.kind === "DRIVE");
      const direction = drives[0].direction?.value;
      const quarter = direction === "CW" ? face : `${face}'`;
      expect(direction).toMatch(/^(CW|CCW)$/);
      expect(drives.every(event => event.direction?.value === direction && event.direction?.evidence === "MODEL_ASSUMPTION")).toBe(true);
      expect(drives.reduce((units, event) => units + event.turnUnits!, 0)).toBe(2);
      expect(trace.observations.driveEvents.value).toBe(drives.length);
      expect(trace.steps[0].after.wrist[face === "R" ? "right" : "left"].value).toBeNull();
      expect(replay(`${quarter} ${quarter}`).playback.at(-1)).toBe(replay(move).playback.at(-1));
    }
    expect(new Set(result.traces.map(trace => [trace.steps[0].events.find(event => event.kind === "DRIVE")!.direction!.value,
      trace.observations.driveEvents.value].join("/"))).size).toBe(4);
  });

  it("counts simultaneous drives once and sequential drives separately", () => {
    const combined = analyze("U").traces.find(trace => trace.id === "u-right-hand-push")!;
    const coDrive = combined.steps[0].events.find(event => event.kind === "DRIVE")!;
    expect(coDrive.digits.value!.length).toBeGreaterThan(1);
    expect(coDrive.mechanism?.value).toBe("HAND_DRIVE");
    expect(combined.observations).toMatchObject({ driveEvents: { value: 1 }, handEvents: { value: 1 }, fingerEngagements: { value: null } });
    const sequential = analyze("U2").traces[0];
    expect(sequential.steps[0].events.filter(event => event.mechanism?.value === "FINGER_DRIVE")).toHaveLength(2);
    expect(sequential.observations).toMatchObject({ driveEvents: { value: 2 }, fingerEngagements: { value: 2 }, wristEvents: { value: 0 } });
  });

  it.each([
    ["R U R' U R U2 R'", "right", "r-wrist/u-right-index-thumb-top/rp-wrist/u-right-index-thumb-top/r-wrist/u2-right-double/rp-wrist", 8],
    ["L' U' L", "left", "lp-wrist/up-left-index-trigger/l-wrist", 3],
  ] as const)("reuses the side hold through %s", (algorithm, hand, id, drives) => {
    const result = analyze(algorithm, profile21(hand));
    const trace = result.traces[0];
    expect(trace.id).toBe(id);
    expect(trace.steps[0].compatibility).toBe("CONFLICT");
    expect(trace.steps.slice(1).every(step => step.compatibility === "COMPATIBLE")).toBe(true);
    expect(trace.steps.flatMap(step => step.events).filter(event => event.kind === "REPOSITION")).toHaveLength(1);
    expect(result.observations).toMatchObject({
      driveEvents: { value: drives }, gripChanges: { value: 1 }, rotationMagnitude: { value: 0 }, preparationEvents: { value: 1 },
    });
  });

  it("preserves unknown availability and rejects known reserved drive digits", () => {
    const unknown = analyze("R", profile21("right", "unknown-grip")).traces[0];
    expect(unknown.steps[0].compatibility).toBe("UNKNOWN");
    expect(unknown.steps[0].events[0].kind).toBe("REPOSITION");
    expect(unknown.observations.gripChanges.value).toBeNull();
    const r = analyze("R").traces[0].steps[0].after;
    const opposite = techniques21("U").find(technique => technique.id === "u-left-index-pull")!;
    expect(checkGrip21(r, opposite)).toMatchObject({ result: "UNKNOWN", entry: null });
    const m2 = analyze("M2").traces.find(trace => trace.steps[0].after.fingers.R_INDEX.availability.value === "blocked")!.steps[0].after;
    const right = techniques21("U").find(technique => technique.id === "u-ruwix-right")!;
    expect(checkGrip21(m2, right)).toMatchObject({ result: "CONFLICT", entry: null });
  });

  it("gates B/B′ evidence by the annotated sequence and preceding wrist direction", () => {
    expect(EVIDENCE_21.wikiTloh.techniqueIds).toContain("b-tloh-a-perm");
    expect(techniques21("B")).toEqual([]);
    expect(techniques21("B'")).toEqual([]);
    expect(techniques21("B'", A_PERM_CONTEXT, 1, "rp-wrist").map(t => t.id)).toEqual(["b-prime-tloh-a-perm"]);
    expect(techniques21("B", A_PERM_CONTEXT, 11, "r2-ccw-wrist").map(t => t.id)).toEqual(["b-tloh-a-perm"]);
    expect(techniques21("B", A_PERM_CONTEXT, 11, "r2-cw-wrist")).toEqual([]);
    expect(analyze(A_PERM_CONTEXT).traces[0].steps.filter(step => step.token === "B" || step.token === "B'")
      .map(step => step.technique?.id)).toEqual(["b-prime-tloh-a-perm", "b-tloh-a-perm"]);
    expect(techniques21("F2")).toEqual([]);
    expect(techniques21("S")).toEqual([]);
  });

  it("retains wide/rotation replay with unknown hand state and exact geometry", () => {
    const result = analyze("Rw x2");
    expect(result.unknownTechniques).toEqual(["Rw", "x2"]);
    expect(result.observations).toMatchObject({ driveEvents: { value: null }, rotationMagnitude: { value: 2, evidence: ["DERIVED_GEOMETRY"] } });
    const rotation = result.traces[0].steps[1];
    expect(rotation.after.physicalCenters).not.toEqual(rotation.before.physicalCenters);
    expect(rotation.after.hold.value).toBeNull();
    expect(rotation.events[0]).toMatchObject({ kind: "REORIENT", hand: { evidence: "UNKNOWN" } });
    expect(rotation.after.physicalCenters.join("")).toBe([4, 13, 22, 31, 40, 49].map(i => replay("Rw x2").playback[2][i]).join(""));
  });

  it("reproduces the same coverage and keeps the wide-turn fixture incomplete", () => {
    const benchmark = diagnosticCoverage();
    expect(benchmark).toEqual(diagnosticCoverage());
    expect(benchmark.totals).toMatchObject({ actions: 59, fullyComparableV2: 1, fullyComparableV21: 8, v21KnownActions: { driveEvents: 57 } });
    expect(benchmark.catalog.v21).toMatchObject({ techniques: 49, contextualTokens: ["B", "B'"] });
    expect(benchmark.rows.at(-1)?.v21).toMatchObject({ comparable: false, unknownTechniques: ["Rw", "Rw'"] });
  });
});
