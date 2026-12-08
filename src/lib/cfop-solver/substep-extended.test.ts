import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import {
  executionCounts, invertExecutionMove, parseExecutionAlgorithm, parseExecutionMove, toCubeJsMove,
  type CubeFace, type ExecutionMove,
} from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";
import { ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSolved, isF2LSlotSolved, isOLLSolved } from "./detection";
import { analyzeSubstep } from "./substep-analysis";
import { applyNormalizedMove, finalAuf, normalizedPath, replayExecution, replayNormalized, SEARCH_MOVES, selectFrame } from "./substep-frame";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "./substep-reference-model";
import { searchSubstep } from "./substep-search";
import type { SearchStage, SubstepRequest } from "./substep-types";

function upright(cube: Cube) {
  return cube.move(cube.upright()).asString();
}

function reframeInput(state: string, down: CubeFace, front: CubeFace) {
  const { frameColors } = selectFrame(SOLVED_STATE, down, front);
  return upright(Cube.fromString(Array.from(state, face => frameColors[face as CubeFace]).join("")));
}

function searchRequest(stage: SearchStage, facelets: string, frame?: Pick<SubstepRequest, "down" | "front">): SubstepRequest {
  return { stage, facelets, slot: "FR", slices: true, depth: "standard", down: "D", front: "F", ...frame };
}

describe("extended physical notation", () => {
  it("normalizes wide aliases, validates tokens and inverts each execution family", () => {
    const moves = parseExecutionAlgorithm(" U' \t M2\n r u' Fw2 x y' z2 ");
    expect(moves).toEqual(["U'", "M2", "Rw", "Uw'", "Fw2", "x", "y'", "z2"]);
    expect(moves.map(invertExecutionMove)).toEqual(["U", "M2", "Rw'", "Uw", "Fw2", "x'", "y", "z2"]);
    expect(moves.map(invertExecutionMove).map(invertExecutionMove)).toEqual(moves);
    expect(executionCounts(moves)).toEqual({ outerCount: 1, sliceCount: 1, wideCount: 3, rotationCount: 3, turnCount: 5, actionCount: 8 });
    for (const invalid of ["R3", "rw", "Rww", "X", "M2'", "r2'", "z'2", "R\n", "2Rw"]) {
      expect(() => parseExecutionMove(invalid)).toThrow("Unsupported execution move");
    }
  });

  it("agrees with Cube.js for all six physical wide turns, primes and half turns", () => {
    const start = new Cube().move("R U R' D2 F2 L' B").asString();
    const wideRelations = [
      ["Rw", "x", "L"], ["Lw", "x'", "R"], ["Uw", "y", "D"],
      ["Dw", "y'", "U"], ["Fw", "z", "B"], ["Bw", "z'", "F"],
    ] as const;
    for (const [wide, rotation, opposite] of wideRelations) {
      for (const suffix of ["", "'", "2"] as const) {
        const token = parseExecutionMove(wide + suffix);
        const rotate = suffix === "2" ? rotation[0] + "2" : suffix === "'" ? invertExecutionMove(rotation) : rotation;
        const expected = Cube.fromString(start).move(`${rotate} ${opposite}${suffix}`).asString();
        const replay = replayExecution(start, [token]);
        expect(replay.playback).toEqual([start, expected]);
        expect(replay.finalState).toBe(Cube.fromString(start).move(opposite + suffix).asString());
        expect(Cube.fromString(expected).move(toCubeJsMove(invertExecutionMove(token))).asString()).toBe(start);
      }
    }
  });

  it("remaps following turns after either kind of frame change and preserves the target state", () => {
    const start = new Cube().move("R U R'").asString();
    const path = normalizedPath(start, "R U' R'");
    const wide = replayNormalized(start, path, { wideAt: 0 });
    const rotated = replayNormalized(start, path, { rotateBefore: 1, rotation: "x" });
    expect(wide.moves).toEqual(["Lw", "F'", "R'"]);
    expect(rotated.moves[1]).toBe("x");
    expect(rotated.moves[2]).not.toBe("U'");
    for (const replay of [wide, rotated]) {
      expect(replay.finalState).toBe(path.reduce(applyNormalizedMove, start));
      expect(replayExecution(start, replay.moves)).toEqual(replay);
      const cube = Cube.fromString(start);
      expect(replay.playback).toEqual([start, ...replay.moves.map(move => cube.move(toCubeJsMove(move)).asString())]);
    }
  });

  it("distinguishes a final normalized AUF from a physical rotation", () => {
    const start = new Cube().move("U2").asString();
    const index = SEARCH_MOVES.indexOf("U2");
    const wide = replayNormalized(start, [index], { wideAt: 0 });
    const rotated = replayNormalized(start, [index], { rotateBefore: 0, rotation: "x" });
    expect(wide.moves).toEqual(["Dw2"]);
    expect(finalAuf(wide)).toBe("Dw2");
    expect(rotated.moves[1]).not.toBe("U2");
    expect(finalAuf(rotated)).toBe(rotated.moves[1]);
    expect(wide.finalState).toBe(SOLVED_STATE);
    expect(rotated.finalState).toBe(SOLVED_STATE);
    const reorientation = replayExecution(start, ["x"]);
    expect(finalAuf(reorientation)).toBeNull();
    expect(reorientation.finalState).toBe(start);
  });

  it("withholds complete reference estimates for wide turns and rotations with or without the slice profile", () => {
    const moves: ExecutionMove[] = ["R", "Rw", "M2", "x2", "Rw"];
    expect(analyzeSubstep(moves)).toEqual({ status: "unsupported", moves: ["Rw", "M2", "x2"] });
    expect(analyzeSubstep(moves, EXPERIMENTAL_SLICE_PROFILE_V1)).toEqual({ status: "unsupported", moves: ["Rw", "x2"] });
  });
});

describe("bounded execution alternatives", () => {
  const cases = [
    ["f2l", "R U R'", "R", "F"],
    ["oll", "F R U R' U' F'", "D", "R"],
    ["pll", "M2 U M2 U2 M2 U M2", "D", "F"],
  ] as const;

  it.each(cases)("verifies %s wide and rotated alternatives in the chosen frame", (stage, scramble, down, front) => {
    const initial = upright(new Cube().move(scramble));
    const facelets = reframeInput(initial, down, front);
    const request = searchRequest(stage, facelets, { down, front });
    const result = searchSubstep({ ...request, wide: true, rotations: true });
    expect(result.frameColors.D).toBe(down);
    expect(result.frameColors.F).toBe(front);
    expect(result.candidates.length).toBeLessThanOrEqual(10);
    expect(result.candidates.filter(candidate => candidate.wideCount)).toHaveLength(1);
    expect(result.candidates.filter(candidate => candidate.rotationCount)).toHaveLength(1);
    expect(result.candidates.filter(candidate => !candidate.wideCount && !candidate.rotationCount).length).toBeGreaterThan(1);

    for (const candidate of result.candidates) {
      expect(candidate.playback[0]).toBe(initial);
      const cube = Cube.fromString(initial);
      expect(candidate.playback).toEqual([initial, ...candidate.moves.map(move => cube.move(toCubeJsMove(move)).asString())]);
      const final = upright(cube);
      if (stage === "f2l") {
        expect(isAlignedCrossSolved(final).solved && isF2LSlotSolved(final, "FR")).toBe(true);
        expect(ALL_F2L_SLOTS.every(slot => !isF2LSlotSolved(initial, slot) || isF2LSlotSolved(final, slot))).toBe(true);
      } else if (stage === "oll") {
        expect(isF2LSolved(final).solved && isOLLSolved(final)).toBe(true);
      } else {
        expect(final).toBe(SOLVED_STATE);
      }
    }
  });

  it("keeps controls independent and preserves the normalized optimum when actions differ", () => {
    const request = searchRequest("f2l", new Cube().move("R U R'").asString());
    const defaults = searchSubstep(request);
    const wide = searchSubstep({ ...request, slices: false, wide: true });
    const rotated = searchSubstep({ ...request, slices: false, rotations: true });
    for (const result of [defaults, wide, rotated]) {
      expect(result.status).toBe("optimal");
      expect(result.provenLength).toBe(3);
    }
    expect(defaults.candidates.every(candidate => !candidate.rotationCount && !candidate.wideCount)).toBe(true);
    expect(wide.candidates.every(candidate => !candidate.rotationCount && !candidate.sliceCount)).toBe(true);
    expect(rotated.candidates.every(candidate => !candidate.wideCount && !candidate.sliceCount)).toBe(true);
    expect(wide.candidates.some(candidate => candidate.wideCount === 1 && candidate.turnCount === 3 && candidate.actionCount === 3)).toBe(true);
    expect(rotated.candidates.some(candidate => candidate.rotationCount === 1 && candidate.actionCount === candidate.turnCount + 1)).toBe(true);

    const auf = searchSubstep({ ...searchRequest("pll", new Cube().move("U2").asString()), wide: true, rotations: true });
    expect(auf.provenLength).toBe(1);
    expect(auf.candidates.map(candidate => [candidate.algorithm, candidate.auf])).toEqual([["U2", "U2"], ["Dw2", "Dw2"]]);
  });
});
