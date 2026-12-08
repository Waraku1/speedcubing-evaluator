import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { LIBRARY_STORAGE_KEY, loadLibrary, replaySavedAlgorithm, saveSolverCandidate } from "../../algorithm-library/algorithmLibrary";
import { isAlignedCrossSolved, isF2LSlotSolved } from "../../cfop-solver/detection";
import { executionComparisonPoint21, executionComparisonPointV2 } from "../../cfop-solver/substep-comparison";
import { replayExecution } from "../../cfop-solver/substep-frame";
import { ParetoArchive } from "../../cfop-solver/substep-pareto";
import { searchSubstep, searchSubstepSteps } from "../../cfop-solver/substep-search";
import type { SubstepRequest, SubstepResult } from "../../cfop-solver/substep-types";
import { parseExecutionAlgorithm } from "../../cube/executionNotation";
import { SOLVED_STATE } from "../../cube/moves";
import { executionProfileV1 } from "../contracts";
import { appendResearchObservation, RESEARCH_STORAGE_KEY } from "../research";
import { profileV2 } from "../v2/contracts";
import { appendResearchV2, RESEARCH_STORAGE_KEY_V2 } from "../v2/research";
import { analyzeExecutionV2 } from "../v2/simulate";
import { MODEL_21, profile21 } from "./contracts";
import { appendResearch21, exportResearch21, loadResearch21, RESEARCH_STORAGE_KEY_21 } from "./research";
import { analyzeExecution21 } from "./simulate";

const request = {
  facelets: new Cube().move("R U R'").asString(), down: "D", front: "F", stage: "f2l", slot: "FR",
  depth: "standard", slices: true, strategy: "multi-objective", executionProfile: profile21(),
} satisfies SubstepRequest;

describe("v2.1 Solver and Library integration", () => {
  it("keeps the shortest proof and only compares complete, identical model scopes", () => {
    const result = searchSubstep(request);
    expect(result.provenLength).toBe(3);
    expect(result.comparison).toMatchObject({ executionProfile: { model: MODEL_21 }, budgetMs: 2400 });
    expect(result.comparison!.comparableCount).toBeGreaterThan(0);
    const found = result.candidates.find(item => item.algorithm === "R U' R'")!;
    const frame = { down: request.down, front: request.front, colors: result.frameColors };
    const analysis = analyzeExecution21(found, frame, request.executionProfile, true);
    expect(found.execution21).toMatchObject({ primaryId: analysis.primaryId, observations: analysis.observations, modeledActions: 3 });
    expect(found.execution21).not.toHaveProperty("traces");
    expect(found.playback).toEqual(replayExecution(found.playback[0], found.moves).playback);
    expect(isAlignedCrossSolved(found.playback.at(-1)!).solved).toBe(true);
    expect(isF2LSlotSolved(found.playback.at(-1)!, "FR")).toBe(true);
    const point = executionComparisonPoint21(found.turnCount, analysis)!;
    expect(point.objectives).toEqual([3, 3, 1, 0, 1]);
    const archive = new ParetoArchive();
    expect(archive.offer(found, point)).toBe(true);

    const differentProfile = executionComparisonPoint21(found.turnCount, analyzeExecution21(found, frame, profile21("left")))!;
    expect(() => archive.offer(found, differentProfile)).toThrow("Incompatible execution comparison policies");
    const h = replayExecution(SOLVED_STATE, parseExecutionAlgorithm("M2 U M2 U2 M2 U M2"));
    const old = executionComparisonPointV2(h.moves.length, analyzeExecutionV2(h, frame, profileV2()))!;
    expect(() => archive.offer(found, old)).toThrow("Incompatible execution comparison policies");
    const wide = replayExecution(SOLVED_STATE, parseExecutionAlgorithm("Rw"));
    expect(executionComparisonPoint21(wide.moves.length, analyzeExecution21(wide, frame, profile21()))).toBeNull();
  });

  it("cancels Deep search with bounded summary-only worker results", () => {
    const updates: SubstepResult[] = [];
    let cancelled = false;
    const steps = searchSubstepSteps({ ...request, depth: "deep" }, result => updates.push(result), () => cancelled);
    let iteration = steps.next();
    while (!iteration.done && !updates.some(result => result.candidates.length)) iteration = steps.next();
    cancelled = true;
    while (!iteration.done) iteration = steps.next();
    expect(iteration.value.status).toBe("cancelled");
    expect(iteration.value.candidates.length).toBeGreaterThan(0);
    expect(updates.every(result => result.candidates.length <= 10 &&
      result.candidates.every(item => item.execution21 && !("traces" in item.execution21)))).toBe(true);
  });

  it("replays the same saved record and preserves historical Library and research bytes", () => {
    const result = searchSubstep(request);
    const candidate = result.candidates.find(item => item.algorithm === "R U' R'")!;
    const map = new Map<string, string>();
    const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } };
    const saved = saveSolverCandidate(storage, request, result.frameColors, candidate).entry;
    appendResearchObservation(storage, saved, executionProfileV1(), {
      techniqueNotes: "v1", executionTimeMs: null, gripChanges: null, preparationBreaks: 4,
    });
    appendResearchV2(storage, saved, profileV2(), {
      techniqueNotes: "v2", executionTimeMs: 1250, gripChanges: 0, preparationEvents: null,
    });
    const keys = [LIBRARY_STORAGE_KEY, RESEARCH_STORAGE_KEY, RESEARCH_STORAGE_KEY_V2];
    const before = keys.map(key => storage.getItem(key));
    appendResearch21(storage, saved, request.executionProfile, {
      techniqueNotes: "wrist", executionTimeMs: null, driveEvents: 3, gripChanges: 0, preparationEvents: null,
    });
    expect(keys.map(key => storage.getItem(key))).toEqual(before);
    expect(loadLibrary(storage)[0]).toEqual(saved);
    const replay = replaySavedAlgorithm(loadLibrary(storage)[0]);
    expect(replay.playback).toEqual(candidate.playback);
    const frame = { down: request.down, front: request.front, colors: result.frameColors };
    expect(analyzeExecution21(replay, frame, request.executionProfile)).toEqual(candidate.execution21);
    const observations = loadResearch21(storage);
    expect(observations[0]).toMatchObject({
      model: MODEL_21, driveEvents: 3, gripChanges: 0, evidence: { driveEvents: "OBSERVED", preparationEvents: "UNKNOWN" },
    });
    expect(JSON.parse(exportResearch21(observations)).version).toBe("2.1");
    expect(storage.getItem(RESEARCH_STORAGE_KEY_21)).toBe(exportResearch21(observations));
  });
});
