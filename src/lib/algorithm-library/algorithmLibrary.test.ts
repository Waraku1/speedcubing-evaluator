import { describe, expect, it } from "vitest";
import Cube from "cubejs";
import { analyzeSubstep } from "../cfop-solver/substep-analysis";
import { selectFrame, normalizedPath, replayNormalized } from "../cfop-solver/substep-frame";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "../cfop-solver/substep-reference-model";
import type { CubeFace, SubstepCandidate, SubstepRequest } from "../cfop-solver/substep-types";
import { SOLVED_STATE } from "../cube/moves";
import {
  attemptDurationMs, deleteAlgorithm, editAlgorithm, exportLibrary, importLibrary, LIBRARY_STORAGE_KEY,
  loadLibrary, recordAttempt, replaySavedAlgorithm, saveSolverCandidate, setupSequence, type SavedAlgorithm,
} from "./algorithmLibrary";

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

function upright(cube: Cube) {
  return cube.move(cube.upright()).asString();
}

function candidateFor(state: string, physical: string): SubstepCandidate {
  const replay = replayNormalized(state, normalizedPath(state, physical));
  return {
    algorithm: physical, moves: replay.moves, playback: replay.playback,
    rotationCount: 0, sliceCount: replay.moves.filter(move => /^[MES]/.test(move)).length,
    auf: null, analysis: analyzeSubstep(replay.moves),
  };
}

function f2lFixture() {
  const start = new Cube().move("R U R'").asString();
  const frame = selectFrame(SOLVED_STATE, "R", "F");
  const relabeled = Array.from(start, face => frame.frameColors[face as CubeFace]).join("");
  const facelets = upright(Cube.fromString(relabeled));
  const context = { facelets, down: "R", front: "F", stage: "f2l", slot: "FR" } as const;
  return { context, frameColors: frame.frameColors, candidate: candidateFor(start, "R U' R'") };
}

function pllFixture() {
  const physical = "M2 U M2 U2 M2 U M2";
  const facelets = upright(new Cube().move(physical));
  const context = { facelets, down: "D", front: "F", stage: "pll", slot: "FR" } as const;
  const frame = selectFrame(facelets, "D", "F");
  return { context, frameColors: frame.frameColors, candidate: candidateFor(frame.state, physical) };
}

function save(storage: ReturnType<typeof memoryStorage>, fixture = f2lFixture()) {
  const context: SubstepRequest = { ...fixture.context, slices: true, depth: "standard" };
  return saveSolverCandidate(storage, context, fixture.frameColors, fixture.candidate);
}

describe("Algorithm Library v1", () => {
  it("preserves the original cube separately from playback in a non-default frame", () => {
    const storage = memoryStorage();
    const fixture = f2lFixture();
    const { entry } = save(storage, fixture);
    expect(entry.inputFacelets).not.toBe(entry.playbackStart);
    expect(entry).toMatchObject({ id: expect.any(String), down: "R", front: "F", slot: "FR", stage: "f2l", moveCount: 3 });
    const [restored] = loadLibrary(storage);
    expect(restored).toEqual(entry);
    expect(restored.frameColors).toEqual(fixture.frameColors);
    expect(replaySavedAlgorithm(restored).playback).toEqual(fixture.candidate.playback);
    expect(replaySavedAlgorithm(restored).finalState).toBe(SOLVED_STATE);
  });

  it("preserves physical slice notation and reconstructs setup from the exact final reference", () => {
    const storage = memoryStorage();
    const h = pllFixture();
    const { context, frameColors } = h;
    const { entry } = saveSolverCandidate(storage, context, frameColors, h.candidate);
    const replay = replaySavedAlgorithm(loadLibrary(storage)[0]);
    const cube = Cube.fromString(entry.playbackStart);
    const independentStates = [cube.asString(), ...replay.moves.map(move => cube.move(move).asString())];
    expect(replay.playback).toEqual(independentStates);
    expect(replay.moves.join(" ")).toBe(h.candidate.algorithm);
    expect(Cube.fromString(independentStates.at(-1)!).move(setupSequence(replay.moves)).asString()).toBe(entry.playbackStart);

    const ollStart = new Cube().move("R U R' U R U2 R'").asString();
    const inverseSune = "R U2 R' U' R U' R'";
    const oll = candidateFor(ollStart, inverseSune);
    expect(() => saveSolverCandidate(storage, { ...context, stage: "oll", facelets: ollStart }, frameColors, oll)).not.toThrow();

    const partial = candidateFor(new Cube().move("F R U R' U' F' U").asString(), "U' F U R U' R' F' U");
    const finalReference = partial.playback.at(-1)!;
    const setup = setupSequence(partial.moves);
    expect(finalReference).not.toBe(SOLVED_STATE);
    expect(Cube.fromString(finalReference).move(setup).asString()).toBe(partial.playback[0]);
    expect(new Cube().move(setup).asString()).not.toBe(partial.playback[0]);
  });

  it("round-trips backups, skips duplicate identities and preserves local edits and practice", () => {
    const original = memoryStorage();
    const { entry } = save(original);
    const backup = exportLibrary(loadLibrary(original));
    const other = memoryStorage();
    expect(importLibrary(other, backup)).toMatchObject({ added: 1, skipped: 0, reassigned: 0 });
    expect(loadLibrary(other)).toEqual([entry]);
    editAlgorithm(other, entry.id, "Favorite insert", "Practice left-hand grip.", "Learning");
    recordAttempt(other, entry.id, true, null);
    const repeat = save(other);
    expect(repeat).toMatchObject({ duplicate: true, entry: { id: entry.id } });
    expect(importLibrary(other, backup)).toMatchObject({ added: 0, skipped: 1 });
    expect(loadLibrary(other)[0]).toMatchObject({
      name: "Favorite insert", notes: "Practice left-hand grip.", progress: { attempts: 1, status: "Learning" },
    });
    deleteAlgorithm(other, entry.id);
    expect(loadLibrary(other)).toEqual([]);
  });

  it("keeps both distinct algorithms when an imported ID collides", () => {
    const local = memoryStorage();
    const { entry } = save(local);
    const h = pllFixture();
    const { entry: pll } = saveSolverCandidate(memoryStorage(), h.context, h.frameColors, h.candidate);
    const merged = importLibrary(local, exportLibrary([{ ...pll, id: entry.id }]));
    expect(merged).toMatchObject({ added: 1, skipped: 0, reassigned: 1 });
    expect(merged.entries.map(item => item.algorithm)).toEqual([entry.algorithm, pll.algorithm]);
    expect(new Set(merged.entries.map(item => item.id)).size).toBe(2);
  });

  it("rejects an entire malformed backup without changing stored records", () => {
    const local = memoryStorage();
    const { entry } = save(local);
    const h = pllFixture();
    const { entry: valid } = saveSolverCandidate(memoryStorage(), h.context, h.frameColors, h.candidate);
    const before = local.getItem(LIBRARY_STORAGE_KEY);
    const invalid: SavedAlgorithm[] = [
      { ...entry, algorithm: "R X U", moveCount: 3 },
      { ...entry, inputFacelets: "U".repeat(54) },
      { ...entry, front: entry.down },
      { ...entry, frameColors: { ...entry.frameColors, D: entry.front } },
      { ...entry, playbackStart: entry.inputFacelets },
      { ...entry, algorithm: "U2", moveCount: 1 },
      { ...entry, progress: { ...entry.progress, attempts: 1, successes: 2 } },
      { ...entry, progress: { ...entry.progress, bestTimeMs: 50 } },
    ];
    expect(() => importLibrary(local, "{invalid")).toThrow();
    for (const bad of invalid) {
      expect(() => importLibrary(local, exportLibrary([valid, bad]))).toThrow();
      expect(local.getItem(LIBRARY_STORAGE_KEY)).toBe(before);
    }
  });

  it("reports failed writes without returning a successful save", () => {
    const storage = { ...memoryStorage(), setItem: () => { throw new Error("quota"); } };
    expect(() => save(storage)).toThrow("Could not write to browser storage");
    expect(loadLibrary(storage)).toEqual([]);
  });

  it("counts completed self-reports and only uses timed successes for best time", () => {
    const storage = memoryStorage();
    const { entry } = save(storage);
    const elapsed = attemptDurationMs(200, 760.7);
    expect(elapsed).toBe(561);
    expect(loadLibrary(storage)[0].progress.attempts).toBe(0);
    recordAttempt(storage, entry.id, false, 100);
    recordAttempt(storage, entry.id, true, null);
    recordAttempt(storage, entry.id, true, elapsed);
    recordAttempt(storage, entry.id, true, 900);
    const [updated] = loadLibrary(storage);
    expect(updated.progress).toEqual({
      status: "New", attempts: 4, successes: 3, timedSuccesses: 2, bestTimeMs: 561,
      latestAttemptAt: expect.any(String),
    });
    expect(updated.updatedAt).toBe(updated.progress.latestAttemptAt);
  });

  it("recomputes slice reference estimates while keeping numerical and canonical demand out of backups", () => {
    const storage = memoryStorage();
    const h = pllFixture();
    const { entry } = saveSolverCandidate(storage, h.context, h.frameColors, h.candidate);
    const { moves } = replaySavedAlgorithm(entry);
    expect(analyzeSubstep(moves)).toEqual({ status: "unsupported", moves: ["M2"] });
    expect(analyzeSubstep(moves, EXPERIMENTAL_SLICE_PROFILE_V1)).toMatchObject({
      status: "demand", experimentalProfile: "slice-demand-v1",
    });
    const contents = exportLibrary(loadLibrary(storage));
    expect(contents).not.toMatch(/DomainDemand|artifactId|fingerDemand|experimentalProfile|vectors/);
    expect(() => importLibrary(storage, exportLibrary([{ ...entry, ...{ analysis: analyzeSubstep(moves) } }]))).toThrow();
  });
});
