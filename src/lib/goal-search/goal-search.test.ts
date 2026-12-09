import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { FIXTURES, fixture } from "../../../scripts/verify-multi-method-solver";
import { assertPhysicallySolvableCubeFaceletsV1 } from "../cube/cubeFaceletValidationV1";
import { parseExecutionAlgorithm, toCubeJsMove } from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";
import { prepareCfopGoal } from "../cfop-solver/substep-goal";
import { ParetoArchive } from "../cfop-solver/substep-pareto";
import { isOLLSolved } from "../cfop-solver/detection";
import { profile21 } from "../experimental-execution/v2_1/contracts";
import { fixedPatterns } from "./fixed-patterns";
import { visitDepth } from "./ida";
import { absoluteColors, applyPhysical, assertFixedFacelets, centerKey, edgeOrientation, physicalMove, selectFixedFrame } from "./physical";
import { patternTable } from "./patterns";
import { GOALS, prepareGoal, verifyGoalReplay } from "./registry";
import { comparisonForGoal, searchGoal, searchGoalSteps, type GoalRequest } from "./search";

const cooperative = { pause: () => false, progress: () => {} };
const cube = (moves: string) => new Cube().move(moves).asString();

function collect<T>(work: Generator<void, T>) {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

describe("fixed-frame search", () => {
  it.each(FIXTURES)("%s %s solves a genuine incomplete stage under its exact alphabet", (method, id, scramble) => {
    const request = fixture([method, id, scramble]);
    const goal = prepareGoal(request);
    expect(goal.ready).toBe(true);
    expect(goal.meets(goal.state)).toBe(false);
    const result = searchGoal(request);
    expect(result.status).toBe("optimal");
    const candidate = result.candidates[0];
    expect(result.provenLength).toBe(candidate.turnCount);
    const independent = Cube.fromString(goal.state).move(candidate.moves.map(toCubeJsMove).join(" ")).asString();
    expect(candidate.playback.at(-1)).toBe(independent);
    expect(verifyGoalReplay(goal, candidate.moves).terminal).toBe(independent);
    expect(goal.meets(independent)).toBe(true);
    expect(candidate.moves.every(move => goal.descriptor.allowed.includes(move))).toBe(true);
    expect(JSON.parse(result.goalScope)).toEqual(expect.arrayContaining([method, id, 1, "fixed-spatial-v1", goal.descriptor.allowed, goal.state]));
  });

  it("moves M and Rw physically, and hands off displaced centers to the same LSE frame", () => {
    const request = { ...fixture(FIXTURES[1]), strategy: "multi-objective", executionProfile: profile21() } as const;
    const result = searchGoal({ ...request, extraTurns: 0 });
    expect(result.provenLength).toBe(1);
    const native = result.candidates.find(candidate => candidate.algorithm === "Rw'")!;
    expect(native).toBeDefined();
    expect(native.execution21?.unknownTechniques).toContain("Rw'");
    const selected = result.candidates.find(candidate => candidate.algorithm === "R'")!;
    const terminal = selected.playback.at(-1)!;
    expect(centerKey(terminal)).not.toBe("URFDLB");
    const nextRequest: GoalRequest = { ...fixture(FIXTURES[2]), facelets: absoluteColors(terminal, result.frameColors) };
    const cmll = prepareGoal(nextRequest);
    expect(cmll.ready && cmll.meets(cmll.state)).toBe(true);
    expect(searchGoal(nextRequest)).toMatchObject({ candidates: [], provenLength: 0, status: "already-complete" });
    const lseRequest = { ...nextRequest, goal: fixture(FIXTURES[3]).goal };
    const lse = prepareGoal(lseRequest);
    expect(lse.state).toBe(terminal);
    expect(lse.ready && !lse.meets(lse.state)).toBe(true);
    const pattern = collect(fixedPatterns(lse, cooperative))![0];
    expect(pattern.distance.filter(value => value !== 255).length).toBeGreaterThan(100_000);
    expect(pattern.distance).toContain(255);
    const solved = searchGoal(lseRequest).candidates[0];
    expect(solved.playback.every(state => lse.descriptor.preserve!(state))).toBe(true);
    expect(solved.playback.at(-1)).toBe(SOLVED_STATE);
    expect(solved.moves.some(move => move.startsWith("M"))).toBe(true);
  });

  it("validates reachable center phases and rejects malformed or impossible fixed states", () => {
    const moved = cube("M U M2");
    expect(() => assertFixedFacelets(moved)).not.toThrow();
    expect(() => assertPhysicallySolvableCubeFaceletsV1(moved)).toThrow();
    const swap = (state: string, a: number, b: number) => {
      const chars = [...state]; [chars[a], chars[b]] = [chars[b], chars[a]]; return chars.join("");
    };
    expect(() => assertFixedFacelets("X" + SOLVED_STATE.slice(1))).toThrow();
    expect(() => assertFixedFacelets(swap(moved, 4, 13))).toThrow(/Centers/);
    expect(() => assertFixedFacelets(swap(moved, 7, 19))).toThrow();
    const odd = swap(swap(SOLVED_STATE, 5, 7), 10, 19);
    expect(() => assertFixedFacelets(odd)).toThrow();
    const twist = [...SOLVED_STATE]; [twist[8], twist[9], twist[20]] = [twist[20], twist[8], twist[9]];
    expect(() => assertFixedFacelets(twist.join(""))).toThrow();
  });

  it("maps a non-default target frame independently of the current centers", () => {
    const initial = fixture(FIXTURES[3]);
    const frame = selectFixedFrame(SOLVED_STATE, "R", "F", "canonical").frame;
    const spatial = absoluteColors(initial.facelets, frame.colors);
    const request = { ...initial, facelets: spatial, down: frame.down, front: frame.front };
    const prepared = prepareGoal(request);
    expect(prepared.state).toBe(initial.facelets);
    expect(prepared.ready).toBe(true);
    expect(searchGoal(request).candidates[0].playback.at(-1)).toBe(SOLVED_STATE);
    expect(absoluteColors(SOLVED_STATE, prepared.frame.colors)).not.toBe(spatial);
    expect(searchGoal(request).goalScope).not.toBe(searchGoal(initial).goalScope);
  });

  it("uses Kociemba EO reference stickers and center-independent position coordinates", () => {
    expect(edgeOrientation(SOLVED_STATE)).toBe(0);
    for (const move of ["U", "D", "R", "L", "F2", "B2"]) expect(edgeOrientation(cube(move))).toBe(0);
    for (const move of ["F", "F'", "B", "B'"]) {
      const value = edgeOrientation(cube(move));
      expect(value).toBeGreaterThan(0);
      const eo = Cube.fromString(cube(move)).toJSON().eo;
      expect(eo.reduce((sum, flip) => sum + flip, 0) % 2).toBe(0);
    }
    const state = cube("R");
    expect([23, 12, 48, 14].some(index => state[index] === "U" || state[index] === "D")).toBe(true);
    expect(edgeOrientation(state)).toBe(0);
    expect(edgeOrientation(selectFixedFrame(state, "D", "R", "canonical").state)).not.toBe(0);
  });

  it("leaves last-layer edges free in CMLL and preserves EO for allowed ZZ last-layer moves", () => {
    const cmllRequest = fixture(FIXTURES[2]);
    const initial = prepareGoal(cmllRequest);
    const candidates = searchGoal(cmllRequest).candidates;
    const h = parseExecutionAlgorithm("M2 U M2 U2 M2 U M2");
    const displaced = Cube.fromString(initial.state).move(h.join(" ")).asString();
    const goal = prepareGoal({ ...cmllRequest, facelets: displaced });
    const finished = verifyGoalReplay(goal, candidates[0].moves).terminal;
    expect(goal.meets(finished)).toBe(true);
    expect(finished).not.toBe(SOLVED_STATE);
    for (const row of [FIXTURES[7], FIXTURES[8]]) {
      const request = fixture(row);
      const candidate = searchGoal(request).candidates[0];
      expect(candidate.playback.every(state => edgeOrientation(state) === 0)).toBe(true);
    }
    expect(isOLLSolved(searchGoal(fixture(FIXTURES[7])).candidates[0].playback.at(-1)!)).toBe(true);
  });

  it("rejects invalid prerequisites, versions, and moves", () => {
    for (const index of [1, 2, 3, 6, 7, 8]) {
      expect(() => searchGoal({ ...fixture(FIXTURES[index]), facelets: cube("F") })).toThrow();
    }
    const request = fixture(FIXTURES[3]);
    const goal = prepareGoal(request);
    expect(() => verifyGoalReplay(goal, parseExecutionAlgorithm("x"))).toThrow(/alphabet/);
    expect(() => searchGoal({ ...request, goal: { ...request.goal, version: 2 } } as unknown as GoalRequest)).toThrow(/version/);
  });

  it("keeps admissible pattern bounds below shallow exhaustive distances", () => {
    for (const row of [FIXTURES[0], FIXTURES[3], FIXTURES[4], FIXTURES[7]]) {
      const request = fixture(row);
      const goal = prepareGoal(request);
      const table = collect(fixedPatterns(goal, cooperative))!;
      for (const a of goal.descriptor.allowed.slice(0, 4)) for (const b of goal.descriptor.allowed.slice(0, 4)) {
        const start = cube(`${toCubeJsMove(a)} ${toCubeJsMove(b)}`);
        const prepared = prepareGoal({ ...request, facelets: start });
        if (!prepared.ready) continue;
        const patterns = collect(fixedPatterns(prepared, cooperative))!;
        patterns.forEach((item, index) => expect(item.distance).toBe(table[index].distance));
        expect(Math.max(...patterns.map(item => item.distance[item.start]))).toBeLessThanOrEqual(2);
      }
    }
    const eo = prepareGoal(fixture(FIXTURES[4]));
    const cfop = prepareCfopGoal({ facelets: cube("R U R'"), down: "D", front: "F", stage: "f2l", slot: "FR", slices: false });
    expect(eo.scope).not.toBe(cfop.scope);
    const allOuter = collect(fixedPatterns(eo, cooperative))![0];
    const restricted = prepareGoal(fixture(FIXTURES[6]));
    const rul = collect(fixedPatterns(restricted, cooperative))![0];
    expect(rul.distance).not.toBe(allOuter.distance);
    expect(rul.distance[allOuter.start]).toBe(255);
  });

  it("continues through a zero relaxed bound that misses the exact goal", () => {
    const visited: number[] = [];
    const status = collect(visitDepth({ patterns: [{ distance: new Uint8Array([0]), next: () => 0, start: 0 }],
      naturalOrder: [0], alternateOrder: [0], family: [0], axis: [0], limit: 1, exploration: false, ceiling: () => 1,
      goal: path => { visited.push(path.length); return path.length ? "found" : "continue"; }, control: cooperative }));
    expect(visited).toEqual([0, 1]);
    expect(status).toBe("found");
  });

  it("cancels search and respects budget and comparison scope", () => {
    const request = fixture(FIXTURES[0]);
    expect(searchGoal(request, 0)).toMatchObject({ status: "time-limit", provenLength: null, candidates: [] });
    let cancelled = true;
    expect(collect(searchGoalSteps(request, () => {}, () => cancelled))).toMatchObject({ status: "cancelled", provenLength: null });
    cancelled = false;
    const f2l = { ...fixture(FIXTURES[6]), strategy: "multi-objective", executionProfile: profile21() } as const;
    const result = searchGoal(f2l);
    expect(result.provenLength).toBe(3);
    expect(result.comparison!.comparableCount).toBeGreaterThan(0);
    const candidate = result.candidates.find(item => item.algorithm === "R U' R'")!;
    expect(candidate.execution21).not.toHaveProperty("traces");
    const frame = prepareGoal(f2l).frame;
    const point = comparisonForGoal(candidate, frame, result.goalScope, false)!;
    const archive = new ParetoArchive();
    archive.offer(candidate, point);
    expect(() => archive.offer(candidate, comparisonForGoal(candidate, frame, result.goalScope + "-other", false)!)).toThrow(/Incompatible/);
    const pending = searchGoalSteps(f2l, () => {}, () => cancelled);
    const next = pending.next();
    expect(next.done).toBe(false);
    cancelled = true;
    expect(collect(pending).status).toBe("cancelled");
  });

  it("rejects ZZ last-layer entry when only the F2L pairs are solved", () => {
    const state = new Cube().toJSON();
    state.ep = [1, 0, 2, 3, 5, 4, 6, 7, 8, 9, 10, 11];
    const facelets = new Cube(state).asString();
    expect(edgeOrientation(facelets)).toBe(0);
    expect(prepareGoal({ ...fixture(FIXTURES[7]), facelets }).ready).toBe(false);
    expect(prepareGoal({ ...fixture(FIXTURES[8]), facelets }).ready).toBe(false);
  });

  it("discards an interrupted cold pattern instead of caching partial distances", () => {
    let checks = 0;
    const grid = { size: 1024, targets: [0], next: (state: number, move: number) => {
      const x = state & 31;
      const y = state >> 5;
      return ((x + (move === 0 ? 1 : move === 1 ? 31 : 0)) & 31) +
        (((y + (move === 2 ? 1 : move === 3 ? 31 : 0)) & 31) << 5);
    } };
    expect(collect(patternTable("interruption-fixture", grid, [1, 0, 3, 2], {
      progress: () => {}, pause: () => ++checks >= 3,
    }))).toBeNull();
    const complete = collect(patternTable("interruption-fixture", grid, [1, 0, 3, 2], cooperative))!;
    expect(complete.distance[528]).toBe(32);
  });

  it("uses the same physical permutations as verbatim Cube.js for restricted alphabets", () => {
    const start = cube("L' U2 F B' D R2 M U r");
    for (const token of new Set(GOALS.flatMap(goal => goal.allowed))) {
      expect(applyPhysical(start, physicalMove(token).stickers)).toBe(Cube.fromString(start).move(toCubeJsMove(token)).asString());
    }
  });
});
