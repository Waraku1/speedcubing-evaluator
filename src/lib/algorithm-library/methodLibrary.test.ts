import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { FIXTURES, fixture } from "../../../scripts/verify-multi-method-solver";
import { centerKey } from "../goal-search/physical";
import { prepareGoal } from "../goal-search/registry";
import { searchGoal } from "../goal-search/search";
import { parseExecutionAlgorithm } from "../cube/executionNotation";
import { replayExecution } from "../cfop-solver/substep-frame";
import { LIBRARY_STORAGE_KEY, exportLibrary, setupSequence } from "./algorithmLibrary";
import { exportMethods, importMethods, loadMethods, METHOD_LIBRARY_KEY, recordMethodAttempt,
  replayMethodAlgorithm, saveMethodCandidate } from "./methodLibrary";

describe("method-aware algorithm library", () => {
  it("preserves the original frame, exact playback, inverse setup and independent practice progress", () => {
    const data = new Map([[LIBRARY_STORAGE_KEY, exportLibrary([])]]);
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    const request = fixture(FIXTURES[1]);
    const result = searchGoal(request);
    const entry = saveMethodCandidate(storage, request, result, result.candidates[0]).entry;
    const replay = replayMethodAlgorithm(loadMethods(storage)[0]);
    expect(replay.playback).toEqual(result.candidates[0].playback);
    expect(centerKey(replay.terminal)).not.toBe("URFDLB");
    expect(replayExecution(replay.terminal, parseExecutionAlgorithm(setupSequence(replay.moves))).playback.at(-1)).toBe(entry.playbackStart);
    const backup = JSON.parse(exportMethods(loadMethods(storage)));
    recordMethodAttempt(storage, entry.id, true, 1_235);
    expect(importMethods(storage, backup)).toMatchObject({ added: 0, skipped: 1 });
    expect(loadMethods(storage)[0].progress).toMatchObject({ attempts: 1, successes: 1, bestTimeMs: 1_235 });
    const before = storage.getItem(METHOD_LIBRARY_KEY);
    const bad = { ...backup.entries[0], goal: { ...entry.goal, version: 999 } };
    expect(() => importMethods(storage, { ...backup, entries: [...backup.entries, bad] })).toThrow(/version/);
    expect(() => importMethods(storage, { ...backup, entries: [{ ...backup.entries[0], terminal: entry.playbackStart }] })).toThrow(/terminal/);
    expect(storage.getItem(METHOD_LIBRARY_KEY)).toBe(before);
    expect(storage.getItem(LIBRARY_STORAGE_KEY)).toBe(exportLibrary([]));
    data.delete(METHOD_LIBRARY_KEY);
    expect(importMethods(storage, backup).added).toBe(1);
    expect(loadMethods(storage)).toEqual([entry]);
  });
  it("retains v1 ZZ replays with displaced centers while rejecting a new search from that state", () => {
    const data = new Map<string, string>();
    const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
    const request = fixture(FIXTURES[4]);
    const result = searchGoal(request);
    const example = saveMethodCandidate(storage, request, result, result.candidates[0]).entry;
    data.clear();
    const cube = new Cube({ ...new Cube().toJSON(), center: new Cube().move("M2").toJSON().center });
    const terminal = cube.asString();
    const start = cube.move("F").asString();
    const older = { ...example, inputFacelets: start, playbackStart: start, terminal, algorithm: "F'", moveCount: 1 };
    expect(prepareGoal({ ...request, facelets: start }).blocked).toMatch(/centers in their target positions/);
    expect(importMethods(storage, JSON.parse(exportMethods([older]))).added).toBe(1);
    expect(replayMethodAlgorithm(loadMethods(storage)[0]).terminal).toBe(terminal);
  });
});
