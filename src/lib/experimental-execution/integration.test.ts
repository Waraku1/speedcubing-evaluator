import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { LIBRARY_STORAGE_KEY, loadLibrary, replaySavedAlgorithm, saveSolverCandidate } from "../algorithm-library/algorithmLibrary";
import { executionComparisonPoint, legacyComparisonIdentity, legacyComparisonPoint } from "../cfop-solver/substep-comparison";
import { replayExecution } from "../cfop-solver/substep-frame";
import { ParetoArchive, summarizePareto } from "../cfop-solver/substep-pareto";
import { searchSubstep, searchSubstepSteps } from "../cfop-solver/substep-search";
import type { SubstepRequest, SubstepResult } from "../cfop-solver/substep-types";
import { executionProfileV1 } from "./contracts";
import { appendResearchObservation, exportResearchObservations, loadResearchObservations, RESEARCH_STORAGE_KEY } from "./research";
import { analyzeExecutionV1 } from "./simulate";

const request = {
  facelets: new Cube().move("R U R'").asString(), stage: "f2l", slot: "FR", slices: true,
  wide: true, rotations: true, down: "D", front: "F", depth: "standard",
  strategy: "multi-objective", executionProfile: executionProfileV1(),
} satisfies SubstepRequest;

describe("experimental Simulator integration", () => {
  it("scores actual replay with one profile, retains comparable extended alternatives and rejects mixed policies", () => {
    const result = searchSubstep(request);
    expect(result.provenLength).toBe(3);
    expect(result.comparison).toMatchObject({ executionProfile: request.executionProfile, budgetMs: 2400 });
    expect(result.comparison!.comparableCount).toBeGreaterThan(0);
    expect(result.comparison!.unsupportedCount).toBeGreaterThan(0);
    expect(result.candidates.some(candidate => candidate.rotationCount && candidate.execution &&
      executionComparisonPoint(candidate.turnCount, candidate.execution))).toBe(true);
    expect(result.candidates.some(candidate => candidate.wideCount && candidate.execution &&
      executionComparisonPoint(candidate.turnCount, candidate.execution))).toBe(true);

    const frame = { down: request.down, front: request.front, colors: result.frameColors };
    for (const candidate of result.candidates) {
      const replay = replayExecution(candidate.playback[0], candidate.moves);
      expect(replay.playback).toEqual(candidate.playback);
      expect(candidate.execution).toEqual(analyzeExecutionV1(replay, frame, request.executionProfile!));
    }

    const candidate = result.candidates.find(item => item.algorithm === "R U' R'")!;
    const selected = executionComparisonPoint(candidate.turnCount, candidate.execution!)!;
    const alternate = executionComparisonPoint(candidate.turnCount,
      analyzeExecutionV1(candidate, frame, executionProfileV1("right", "right-anchor")))!;
    const legacy = legacyComparisonPoint(candidate.turnCount, candidate.analysis, legacyComparisonIdentity(frame, false))!;
    const archive = new ParetoArchive();
    expect(archive.offer(candidate, selected)).toBe(true);
    expect(() => archive.offer(candidate, alternate)).toThrow("Incompatible execution comparison policies");
    expect(() => archive.offer(candidate, legacy)).toThrow("Incompatible execution comparison policies");
    expect(() => summarizePareto([{ algorithm: "A", point: selected }, { algorithm: "B", point: alternate }], item => item.point))
      .toThrow("Incompatible execution comparison policies");
  });

  it("cancels cooperatively with verified candidates and bounded progress under the experimental model", () => {
    const snapshots: SubstepResult[] = [];
    let cancelled = false;
    const input = { ...request, facelets: new Cube().move("R U R' U2 R U R'").asString(), depth: "deep" as const };
    const search = searchSubstepSteps(input, event => snapshots.push(event), () => cancelled);
    let next = search.next();
    while (!next.done && !snapshots.some(snapshot => snapshot.candidates.length)) next = search.next();
    cancelled = true;
    while (!next.done) next = search.next();
    expect(next.value.status).toBe("cancelled");
    expect(next.value.candidates.length).toBeGreaterThan(0);
    expect(next.value.comparison!.comparableCount).toBeLessThanOrEqual(128);
    expect(next.value.comparison!.unsupportedCount).toBeLessThanOrEqual(12);
    expect(snapshots.every(snapshot => snapshot.candidates.length <= 10)).toBe(true);
  });

  it("reopens saved algorithms and appends independent, exportable research records", () => {
    const result = searchSubstep(request);
    const candidate = result.candidates.find(item => item.algorithm === "R U' R'")!;
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
    const saved = saveSolverCandidate(storage, request, result.frameColors, candidate).entry;
    const libraryBefore = storage.getItem(LIBRARY_STORAGE_KEY);
    const [prior] = appendResearchObservation(storage, saved, request.executionProfile!, {
      techniqueNotes: "Observed left-anchor setup", executionTimeMs: 900, gripChanges: 0, preparationBreaks: null,
    });
    appendResearchObservation(storage, saved, executionProfileV1("left"), {
      techniqueNotes: null, executionTimeMs: null, gripChanges: null, preparationBreaks: 2,
    });
    const [reopened] = loadLibrary(storage);
    expect(replaySavedAlgorithm(reopened).playback).toEqual(candidate.playback);
    expect(reopened.progress).toEqual(saved.progress);
    expect(reopened).not.toHaveProperty("execution");
    expect(storage.getItem(LIBRARY_STORAGE_KEY)).toBe(libraryBefore);
    const reloaded = loadResearchObservations({ ...storage });
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0]).toEqual(prior);
    expect(reloaded[0].algorithm).toMatchObject({ id: saved.id, algorithm: saved.algorithm, inputFacelets: saved.inputFacelets });
    expect(reloaded[0].evidence).toEqual({
      techniqueNotes: "SELF_REPORTED", executionTimeMs: "SELF_REPORTED", gripChanges: "OBSERVED", preparationBreaks: "UNKNOWN",
    });
    expect(JSON.parse(exportResearchObservations(reloaded))).toMatchObject({ schemaId: "AES_EXECUTION_RESEARCH", version: 1, entries: reloaded });
    const raw = storage.getItem(RESEARCH_STORAGE_KEY);
    expect(() => appendResearchObservation(storage, saved, request.executionProfile!, {
      techniqueNotes: null, executionTimeMs: -100, gripChanges: null, preparationBreaks: null,
    })).toThrow();
    expect(storage.getItem(RESEARCH_STORAGE_KEY)).toBe(raw);
  });
});
