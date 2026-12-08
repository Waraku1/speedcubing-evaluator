import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { loadLibrary, replaySavedAlgorithm, saveSolverCandidate } from "../algorithm-library/algorithmLibrary";
import { SOLVED_STATE } from "../cube/moves";
import { executionCounts, isSliceMove } from "../cube/executionNotation";
import { ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSolved, isF2LSlotSolved, isOLLSolved } from "./detection";
import { analyzeSubstep } from "./substep-analysis";
import { replayExecution, selectFrame } from "./substep-frame";
import { comparisonObjectives, summarizePareto } from "./substep-pareto";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "./substep-reference-model";
import { searchSubstep, searchSubstepSteps } from "./substep-search";
import type { CubeFace, SearchStage, SubstepCandidate, SubstepRequest, SubstepResult } from "./substep-types";

const tradeoffScramble = "R U R' U2 R U R'";
const greater = "R U' R' U' R U2 R'";

function upright(cube: Cube) {
  return cube.move(cube.upright()).asString();
}

function request(stage: SearchStage, algorithm: string): SubstepRequest {
  return {
    stage, facelets: upright(new Cube().move(algorithm)), slot: "FR", slices: true,
    depth: "standard", down: "D", front: "F",
  };
}

function objectives(candidate: SubstepCandidate) {
  return comparisonObjectives(candidate.turnCount, candidate.analysis);
}

describe("two-phase substep search", () => {
  it("discovers a longer non-dominated F2L solution beyond the shortest candidate pool", () => {
    const input = request("f2l", tradeoffScramble);
    const shortest = searchSubstep(input);
    expect(shortest).toMatchObject({ status: "optimal", provenLength: 6 });
    expect(shortest.candidates).toHaveLength(10);

    const multi = searchSubstep({ ...input, strategy: "multi-objective" });
    expect(multi).toMatchObject({ provenLength: 6, comparison: { bestKnownLength: 6, turnLimit: 8, extraTurns: 2 } });
    expect(multi.candidates.length).toBeGreaterThan(shortest.candidates.length);
    const { nondominated } = summarizePareto(multi.candidates, objectives);
    const candidate = multi.candidates.find(item => item.algorithm === greater)!;
    expect(candidate).toMatchObject({ turnCount: 7, discoveryPhase: "exploration" });
    expect(nondominated.has(candidate.algorithm)).toBe(true);
    expect(objectives(candidate)?.map(value => Number(value.toFixed(6)))).toEqual([7, 3.84, 1.4, 0, 0.7]);
    expect(replayExecution(input.facelets, candidate.moves).playback).toEqual(candidate.playback);
    const final = replayExecution(input.facelets, candidate.moves).finalState;
    expect(isAlignedCrossSolved(final).solved && isF2LSlotSolved(final, "FR")).toBe(true);
    expect(ALL_F2L_SLOTS.every(slot => !isF2LSlotSolved(input.facelets, slot) || isF2LSlotSolved(final, slot))).toBe(true);

    const local = new Map<string, string>();
    const storage = { getItem: (key: string) => local.get(key) ?? null, setItem: (key: string, value: string) => { local.set(key, value); } };
    saveSolverCandidate(storage, input, multi.frameColors, candidate);
    const [saved] = loadLibrary(storage);
    expect(replaySavedAlgorithm(saved).playback).toEqual(candidate.playback);
    expect(saved).not.toHaveProperty("discoveryPhase");
    const tight = searchSubstep({ ...input, strategy: "multi-objective", extraTurns: 0 });
    expect(tight.candidates.every(item => item.turnCount === 6)).toBe(true);
  });

  it("verifies OLL and scores exact physical replay under the selected profile and frame", () => {
    const input = request("oll", "F R U R' U' F'");
    const { frameColors } = selectFrame(SOLVED_STATE, "D", "R");
    const relabeled = Array.from(input.facelets, face => frameColors[face as CubeFace]).join("");
    const facelets = upright(Cube.fromString(relabeled));
    const search = { ...input, facelets, front: "R", strategy: "multi-objective" } as const;
    const off = searchSubstep(search);
    const on = searchSubstep({ ...search, experimentalSliceDemand: true, wide: true, rotations: true });
    expect(off.candidates.some(candidate => candidate.sliceCount && !objectives(candidate))).toBe(true);
    expect(on.candidates.some(candidate => candidate.sliceCount && objectives(candidate))).toBe(true);
    expect(on.candidates.filter(candidate => candidate.wideCount || candidate.rotationCount)).toHaveLength(2);
    for (const candidate of on.candidates) {
      const replay = replayExecution(input.facelets, candidate.moves);
      expect(replay.playback).toEqual(candidate.playback);
      expect(isF2LSolved(replay.finalState).solved && isOLLSolved(replay.finalState)).toBe(true);
      expect(candidate.analysis).toEqual(analyzeSubstep(replay.moves, EXPERIMENTAL_SLICE_PROFILE_V1));
      expect(executionCounts(replay.moves).turnCount).toBe(candidate.turnCount);
    }
    const reclassified = off.candidates.filter(candidate => candidate.moves.some(isSliceMove) &&
      analyzeSubstep(candidate.moves, EXPERIMENTAL_SLICE_PROFILE_V1).status === "demand");
    expect(reclassified.length).toBeGreaterThan(0);
  });

  it("retains a verified slice PLL candidate when numerical comparison is unavailable", () => {
    const input = request("pll", "M2 U M2 U2 M2 U M2");
    const result = searchSubstep({ ...input, strategy: "multi-objective" });
    const hPerm = result.candidates.find(candidate => candidate.algorithm === "M2 U M2 U2 M2 U M2")!;
    expect(hPerm).toBeDefined();
    expect(objectives(hPerm)).toBeNull();
    expect(replayExecution(input.facelets, hPerm.moves).finalState).toBe(SOLVED_STATE);
    expect(result.comparison?.unsupportedCount).toBeGreaterThan(0);
    expect(result.candidates.every(candidate => replayExecution(input.facelets, candidate.moves).finalState === SOLVED_STATE)).toBe(true);
    const noBudget = searchSubstep({ ...input, strategy: "multi-objective" }, undefined, 0);
    expect(noBudget).toMatchObject({ status: "no-solution", timedOut: true, provenLength: null });
  });

  it("flushes retained candidates on cooperative cancellation with bounded progress", () => {
    const input = request("f2l", tradeoffScramble);
    const progress: SubstepResult[] = [];
    let cancelled = false;
    const search = searchSubstepSteps({ ...input, depth: "deep", strategy: "multi-objective", experimentalSliceDemand: true },
      snapshot => progress.push(snapshot), () => cancelled);
    let step = search.next();
    while (!step.done && !progress.some(snapshot => snapshot.comparison!.comparableCount > 10)) step = search.next();
    expect(step.done).toBe(false);
    cancelled = true;
    step = search.next();
    while (!step.done) step = search.next();
    expect(step.value.status).toBe("cancelled");
    expect(progress.every(snapshot => snapshot.candidates.length <= 10)).toBe(true);
    expect(step.value.candidates.length).toBeGreaterThan(10);
    expect(step.value.candidates.length).toBe(step.value.comparison?.comparableCount);
  });
});
