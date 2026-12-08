import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { LIBRARY_STORAGE_KEY, loadLibrary, replaySavedAlgorithm, saveSolverCandidate } from "../../algorithm-library/algorithmLibrary";
import { executionComparisonPoint, executionComparisonPointV2 } from "../../cfop-solver/substep-comparison";
import { isAlignedCrossSolved, isF2LSlotSolved } from "../../cfop-solver/detection";
import { ParetoArchive } from "../../cfop-solver/substep-pareto";
import { searchSubstep, searchSubstepSteps } from "../../cfop-solver/substep-search";
import type { SubstepRequest, SubstepResult } from "../../cfop-solver/substep-types";
import { analyzeExecutionV1 } from "../simulate";
import { executionProfileV1 } from "../contracts";
import { appendResearchObservation, loadResearchObservations, RESEARCH_STORAGE_KEY } from "../research";
import { MODEL_V2, profileV2 } from "./contracts";
import { appendResearchV2, exportResearchV2, loadResearchV2, RESEARCH_STORAGE_KEY_V2 } from "./research";
import { analyzeExecutionV2 } from "./simulate";

const request = {
  facelets: new Cube().move("F' U F").asString(), down: "D", front: "F", stage: "f2l",
  slot: "FR", depth: "standard", slices: true, strategy: "multi-objective", executionProfile: profileV2(),
} satisfies SubstepRequest;

describe("v2 Solver and Library integration", () => {
  it("uses comparable primary traces under the v2 budget and never mixes profiles or v1", () => {
    const result = searchSubstep(request);
    expect(result.provenLength).toBe(3);
    expect(result.comparison).toMatchObject({ executionProfile: { model: MODEL_V2 }, budgetMs: 2400 });
    expect(result.comparison!.comparableCount).toBeGreaterThan(0);
    expect(result.comparison!.unsupportedCount).toBeGreaterThan(0);
    const found = result.candidates.find(item => item.algorithm === "F' U' F")!;
    const frame = { down: request.down, front: request.front, colors: result.frameColors };
    const analysis = analyzeExecutionV2(found, frame, request.executionProfile, true);
    expect(found.executionV2).toMatchObject({ primaryId: analysis.primaryId, observations: analysis.observations, modeledActions: 3 });
    expect(found.executionV2).not.toHaveProperty("traces");
    expect(isAlignedCrossSolved(found.playback.at(-1)!).solved).toBe(true);
    expect(isF2LSlotSolved(found.playback.at(-1)!, "FR")).toBe(true);
    const point = executionComparisonPointV2(found.turnCount, analysis)!;
    expect(point.objectives).toEqual([3, 3, 3, 0, 3]);
    const alternate = executionComparisonPointV2(found.turnCount, analyzeExecutionV2(found, frame, profileV2("left")))!;
    expect(alternate.identity).not.toBe(point.identity);
    const v1 = executionComparisonPoint(found.turnCount, analyzeExecutionV1(found, frame, executionProfileV1()))!;
    const archive = new ParetoArchive();
    expect(archive.offer(found, point)).toBe(true);
    expect(() => archive.offer(found, alternate)).toThrow("Incompatible execution comparison policies");
    expect(() => archive.offer(found, v1)).toThrow("Incompatible execution comparison policies");
  });

  it("cancels v2 search with bounded summary-only progress", () => {
    const progress: SubstepResult[] = [];
    let cancelled = false;
    const search = searchSubstepSteps({ ...request, depth: "deep" }, result => progress.push(result), () => cancelled);
    let iteration = search.next();
    while (!iteration.done && !progress.some(result => result.candidates.length)) iteration = search.next();
    cancelled = true;
    while (!iteration.done) iteration = search.next();
    expect(iteration.value.status).toBe("cancelled");
    expect(iteration.value.candidates.length).toBeGreaterThan(0);
    expect(progress.every(result => result.candidates.length <= 10 &&
      result.candidates.every(item => !("traces" in item.executionV2!)))).toBe(true);
  });

  it("reopens the same Library algorithm and retains old research without reinterpretation", () => {
    const result = searchSubstep(request);
    const candidate = result.candidates.find(item => item.algorithm === "F' U' F")!;
    const map = new Map<string, string>();
    const storage = { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => { map.set(key, value); } };
    const saved = saveSolverCandidate(storage, request, result.frameColors, candidate).entry;
    const libraryBytes = storage.getItem(LIBRARY_STORAGE_KEY);
    appendResearchObservation(storage, saved, executionProfileV1(), {
      techniqueNotes: "v1", executionTimeMs: null, gripChanges: null, preparationBreaks: 4,
    });
    const v1Bytes = storage.getItem(RESEARCH_STORAGE_KEY);
    appendResearchV2(storage, saved, request.executionProfile, {
      techniqueNotes: "v2", executionTimeMs: 1250, gripChanges: 0, preparationEvents: null,
    });
    const library = loadLibrary(storage);
    expect(library[0]).toEqual(saved);
    const replay = replaySavedAlgorithm(library[0]);
    expect(replay.playback).toEqual(candidate.playback);
    expect(storage.getItem(LIBRARY_STORAGE_KEY)).toBe(libraryBytes);
    expect(loadResearchObservations(storage)[0].preparationBreaks).toBe(4);
    expect(storage.getItem(RESEARCH_STORAGE_KEY)).toBe(v1Bytes);
    expect(loadResearchV2(storage)[0]).toMatchObject({ model: MODEL_V2, preparationEvents: null, gripChanges: 0,
      evidence: { gripChanges: "OBSERVED", preparationEvents: "UNKNOWN", executionTimeMs: "SELF_REPORTED" },
    });
    expect(JSON.parse(exportResearchV2(loadResearchV2(storage))).version).toBe(2);
    expect(storage.getItem(RESEARCH_STORAGE_KEY_V2)).toContain(MODEL_V2);
  });
});
