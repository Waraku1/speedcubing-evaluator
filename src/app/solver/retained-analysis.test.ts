import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { replayExecution, selectFrame } from "@/lib/cfop-solver/substep-frame";
import { ParetoArchive } from "@/lib/cfop-solver/substep-pareto";
import type { SubstepCandidate } from "@/lib/cfop-solver/substep-types";
import { executionCounts, parseExecutionAlgorithm } from "@/lib/cube/executionNotation";
import { profile21 } from "@/lib/experimental-execution/v2_1/contracts";
import { candidateRow } from "./retained-analysis";

describe("retained-set reanalysis", () => {
  it("keeps verified playback and scopes each profile and goal independently", () => {
    const input = new Cube().move("R U R'").asString();
    const frame = { down: "D", front: "F", colors: selectFrame(input, "D", "F").frameColors } as const;
    const algorithm = "R U' R'";
    const moves = parseExecutionAlgorithm(algorithm);
    const { playback } = replayExecution(input, moves);
    const candidate: SubstepCandidate = { ...executionCounts(moves), moves, playback, algorithm, auf: null, analysis: analyzeSubstep(moves) };
    const right = candidateRow(candidate, frame, "goal-a", { profile: profile21(), sliceDemand: false });
    const left = candidateRow(candidate, frame, "goal-a", { profile: profile21("left"), sliceDemand: false });
    const otherGoal = candidateRow(candidate, frame, "goal-b", { profile: profile21(), sliceDemand: false });
    expect(right.candidate).toBe(candidate);
    expect(right.candidate.playback).toBe(playback);
    expect(right.execution21).not.toHaveProperty("traces");
    expect(right.point?.objectives[0]).toBe(3);
    expect(candidate.execution21).toBeUndefined();
    const archive = new ParetoArchive();
    expect(archive.offer(candidate, right.point!)).toBe(true);
    expect(() => archive.offer(candidate, left.point!)).toThrow(/Incompatible/);
    expect(() => archive.offer(candidate, otherGoal.point!)).toThrow(/Incompatible/);
  });

  it("keeps a physically replayed wide turn outside complete v2.1 comparisons", () => {
    const input = new Cube().move("r").asString();
    const colors = selectFrame(new Cube().asString(), "D", "F").frameColors;
    const algorithm = "Rw'";
    const moves = parseExecutionAlgorithm(algorithm);
    const { playback } = replayExecution(input, moves);
    const candidate: SubstepCandidate = { ...executionCounts(moves), moves, playback, algorithm, auf: null, analysis: analyzeSubstep(moves) };
    const row = candidateRow(candidate, { down: "D", front: "F", colors }, "roux-second", { profile: profile21(), sliceDemand: false });
    expect(row.candidate.playback).toBe(playback);
    expect(row.execution21?.unknownTechniques).toContain("Rw'");
    expect(row.point).toBeNull();
  });
});
