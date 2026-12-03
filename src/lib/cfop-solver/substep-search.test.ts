import { describe, expect, it } from "vitest";
import Cube from "cubejs";
import { applyMoves, SOLVED_STATE } from "../cube/moves";
import { EvaluatorPipeline } from "../evaluator/pipeline/EvaluatorPipeline";
import { createInitialHumanState } from "../evaluator/transition/HumanStateFactory";
import { generateTransitions } from "../evaluator/transition/TransitionGenerator";
import { ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSlotSolved, isF2LSolved, isOLLSolved } from "./detection";
import { analyzeSubstep } from "./substep-analysis";
import { applyNormalizedMove, normalizedPath, replayNormalized, SEARCH_MOVES, selectFrame } from "./substep-frame";
import { searchSubstep } from "./substep-search";
import { CUBE_FACES, OPPOSITE, type SubstepRequest } from "./substep-types";

function upright(cube: Cube) {
  return new Cube(cube.toJSON()).move(cube.upright()).asString();
}

function scramble(algorithm: string) {
  return upright(new Cube().move(algorithm));
}

const request = (stage: SubstepRequest["stage"], facelets: string): SubstepRequest =>
  ({ facelets, stage, slices: true, slot: "FR", depth: "standard", down: "D", front: "F" });

describe("slice-aware CFOP search", () => {
  it("agrees with independent physical replay for all slice variants in mixed frames", () => {
    const initial = scramble("R F2 D' L U B2");
    for (const move of SEARCH_MOVES.slice(18)) {
      const algorithm = `${move} R U' F2 S' D E2 L' M B`;
      const path = normalizedPath(initial, algorithm);
      const replay = replayNormalized(initial, path);
      expect(replay.moves.join(" ")).toBe(algorithm);
      expect(replay.finalState).toBe(path.reduce(applyNormalizedMove, initial));
      expect(replay.playback.at(-1)).toBe(Cube.fromString(initial).move(algorithm).asString());
      const inverse = move.endsWith("2") ? move : move.endsWith("'") ? move[0] : move + "'";
      expect(scramble(`${move} ${inverse}`)).toBe(SOLVED_STATE);
    }
  });

  it("expresses all 24 frames using the requested D and F centers", () => {
    const frames = new Set<string>();
    for (const down of CUBE_FACES) for (const front of CUBE_FACES) {
      if (front === down || front === OPPOSITE[down]) continue;
      const { frameColors, state } = selectFrame(SOLVED_STATE, down, front);
      expect(frameColors.D).toBe(down);
      expect(frameColors.F).toBe(front);
      expect(state).toBe(SOLVED_STATE);
      frames.add(Object.values(frameColors).join(""));
    }
    expect(frames.size).toBe(24);
  });

  it("solves an F2L target and preserves the cross and all protected slots", () => {
    for (const alg of ["R U R'", "R U R' U2 R U R'"]) {
      const initial = scramble(alg);
      const protectedSlots = ALL_F2L_SLOTS.filter(slot => isF2LSlotSolved(initial, slot));
      expect(protectedSlots).toHaveLength(3);
      const { candidates } = searchSubstep(request("f2l", initial), undefined, 900);
      expect(candidates.length).toBeGreaterThan(1);
      expect(new Set(candidates.map(candidate => candidate.algorithm)).size).toBe(candidates.length);
      for (const candidate of candidates) {
        const final = upright(Cube.fromString(initial).move(candidate.algorithm));
        expect(isAlignedCrossSolved(final).solved).toBe(true);
        expect(isF2LSlotSolved(final, "FR")).toBe(true);
        expect(protectedSlots.every(slot => isF2LSlotSolved(final, slot))).toBe(true);
      }
    }
  });

  it("certifies a shallow optimum that agrees with exhaustive independent physical enumeration", () => {
    const initial = scramble("R U R'");
    const goal = (cube: Cube) => isF2LSolved(upright(cube)).solved;
    const start = Cube.fromString(initial);
    const expand = (cube: Cube, depth: number): boolean => {
      if (depth === 0) return goal(cube);
      return SEARCH_MOVES.some(move => expand(new Cube(cube.toJSON()).move(move), depth - 1));
    };
    expect(expand(start, 0)).toBe(false);
    expect(expand(start, 1)).toBe(false);
    expect(expand(start, 2)).toBe(false);
    expect(expand(start, 3)).toBe(true);
    expect(searchSubstep(request("f2l", initial), undefined, 1000).provenLength).toBe(3);
    const result = searchSubstep(request("pll", scramble("U2")), undefined, 100);
    expect(result.provenLength).toBe(1);
    expect(result.candidates.map(candidate => [candidate.algorithm, candidate.auf])).toEqual([["U2", "U2"]]);
  });

  it("solves OLL directly and preserves F2L even when permutation remains unsolved", () => {
    const initial = scramble("F R U R' U' F'");
    const result = searchSubstep({ ...request("oll", initial), slices: false }, undefined, 900);
    expect(result.candidates.length).toBeGreaterThan(1);
    for (const candidate of result.candidates) {
      const final = upright(Cube.fromString(initial).move(candidate.algorithm));
      expect(isF2LSolved(final).solved && isOLLSolved(final)).toBe(true);
      expect(candidate.sliceCount).toBe(0);
    }
    expect(result.candidates.some(candidate => upright(Cube.fromString(initial).move(candidate.algorithm)) !== SOLVED_STATE)).toBe(true);
  });

  it("finds native slice PLL and verifies every full algorithm, including a final AUF", () => {
    const h = scramble("M2 U M2 U2 M2 U M2");
    const result = searchSubstep(request("pll", h), undefined, 1200);
    expect(result.candidates.some(candidate => candidate.sliceCount > 0 && candidate.moves.length === 7)).toBe(true);
    for (const candidate of result.candidates) {
      expect(upright(Cube.fromString(h).move(candidate.algorithm))).toBe(SOLVED_STATE);
    }
    const t = scramble("R U R' U' R' F R2 U' R' U' R U R' F' U");
    const auf = searchSubstep(request("pll", t), undefined, 600).candidates.find(candidate => candidate.auf);
    expect(auf).toBeDefined();
    expect(auf!.moves.at(-1)).toBe(auf!.auf);
    expect(upright(Cube.fromString(t).move(auf!.algorithm))).toBe(SOLVED_STATE);
    expect(upright(Cube.fromString(t).move(auf!.moves.slice(0, -1).join(" ")))).not.toBe(SOLVED_STATE);
  });

  it("uses the existing Demand pipeline in execution order and reports unsupported slices", () => {
    const moves = ["R", "U2", "R'"] as const;
    const pipeline = new EvaluatorPipeline();
    const { vectors } = pipeline.advanceToDemand(generateTransitions(createInitialHumanState(), [...moves]));
    expect(analyzeSubstep([...moves])).toMatchObject({ status: "demand", vectors });
    expect(analyzeSubstep(["R", "M2", "E'", "S"])).toEqual({ status: "unsupported", moves: ["M2", "E'", "S"] });
  });

  it("handles prerequisites, completed stages and exhausted budgets", () => {
    const invalidF2L = applyMoves(SOLVED_STATE, ["R"]);
    expect(() => searchSubstep(request("f2l", invalidF2L))).toThrow("クロス");
    expect(() => searchSubstep(request("oll", invalidF2L))).toThrow("F2L");
    expect(() => searchSubstep(request("pll", scramble("R U R' U R U2 R'")))).toThrow("OLL");
    for (const stage of ["f2l", "oll", "pll"] as const) {
      expect(searchSubstep(request(stage, SOLVED_STATE))).toMatchObject({ status: "already-complete", candidates: [] });
    }
    expect(searchSubstep(request("f2l", scramble("R U R'")), undefined, 0)).toMatchObject({
      status: "no-solution", timedOut: true, provenLength: null,
    });
  });
});
