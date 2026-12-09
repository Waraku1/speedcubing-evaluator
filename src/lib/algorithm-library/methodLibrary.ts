import { CUBE_FACES, parseExecutionAlgorithm } from "../cube/executionNotation";
import { ALL_F2L_SLOTS } from "../cfop-solver/detection";
import type { SubstepCandidate } from "../cfop-solver/substep-types";
import { PHYSICAL_COORDINATE } from "../goal-search/physical";
import { GOAL_VERSION, prepareGoal, resolveGoal, verifyGoalReplay, type FixedInput } from "../goal-search/registry";
import type { GoalResult } from "../goal-search/search";
import { hasFields, isCount, isOneOf, isRecord, isTimestamp, parseProgress, recordProgress, updateTimestamp,
  type LearningStatus, type LibraryStorage, type SavedAlgorithm } from "./algorithmLibrary";

export const METHOD_LIBRARY_KEY = "aes.methodLibrary.v1";
export const METHOD_LIBRARY_SCHEMA = "AES_METHOD_ALGORITHM_LIBRARY";
type MethodSource = Omit<FixedInput, "facelets"> & Pick<SavedAlgorithm, "inputFacelets" | "frameColors" | "algorithm" | "playbackStart" | "moveCount" | "auf"> & {
  coordinate: typeof PHYSICAL_COORDINATE; terminal: string;
};
export type MethodAlgorithm = MethodSource & Pick<SavedAlgorithm, "id" | "createdAt" | "updatedAt" | "name" | "notes" | "progress">;
export type LibraryAlgorithm = SavedAlgorithm | MethodAlgorithm;

export function stageLabel(entry: LibraryAlgorithm) {
  return "goal" in entry ? resolveGoal(entry.goal).label : entry.stage.toUpperCase();
}

export function replayMethodAlgorithm(source: MethodSource) {
  const goal = prepareGoal({ ...source, facelets: source.inputFacelets }, "library-v1-replay");
  if (goal.meets(goal.state) || goal.state !== source.playbackStart || source.coordinate !== goal.descriptor.coordinate ||
    CUBE_FACES.some(face => goal.frame.colors[face] !== source.frameColors[face])) {
    throw new Error("Saved method start or solving frame is invalid.");
  }
  const moves = parseExecutionAlgorithm(source.algorithm);
  if (!moves.length || moves.length !== source.moveCount || moves.join(" ") !== source.algorithm) throw new Error("Invalid algorithm action count or notation.");
  const replay = verifyGoalReplay(goal, moves);
  const last = moves.at(-1);
  const auf = last && (source.goal.id === "zz-pll" || source.goal.id === "cmll") && /^U[2']?$/.test(last) ? last : null;
  if (source.terminal !== replay.terminal || auf !== source.auf) throw new Error("Invalid saved terminal state or AUF.");
  return replay;
}

function identity(entry: MethodSource) {
  return JSON.stringify([entry.goal.method, entry.goal.id, entry.goal.version, entry.coordinate,
    entry.playbackStart, entry.down, entry.front, entry.slot, entry.algorithm]);
}
function parseEntry(value: unknown): MethodAlgorithm {
  if (!isRecord(value) || !hasFields(value, [
    "goal", "coordinate", "basis", "inputFacelets", "down", "front", "slot", "frameColors", "algorithm",
    "playbackStart", "terminal", "moveCount", "auf", "id", "createdAt", "updatedAt", "name", "notes", "progress",
  ])) throw new Error("Invalid method algorithm fields.");
  const { goal, coordinate, basis, inputFacelets, down, front, slot, frameColors, algorithm,
    playbackStart, terminal, moveCount, auf, id, createdAt, updatedAt, name, notes } = value;
  if (!isRecord(goal) || !hasFields(goal, ["method", "id", "version"]) || goal.version !== GOAL_VERSION ||
    !isOneOf(goal.method, ["roux", "zz"]) || typeof goal.id !== "string") throw new Error("Unknown method goal or unsupported goal version.");
  const descriptor = resolveGoal(goal as FixedInput["goal"]);
  if (coordinate !== PHYSICAL_COORDINATE || !isOneOf(basis, ["canonical", "spatial"] as const) ||
    typeof inputFacelets !== "string" || !isOneOf(down, CUBE_FACES) || !isOneOf(front, CUBE_FACES) ||
    (slot !== null && !isOneOf(slot, ALL_F2L_SLOTS)) || !isRecord(frameColors) || !hasFields(frameColors, CUBE_FACES) ||
    !CUBE_FACES.every(face => isOneOf(frameColors[face], CUBE_FACES)) ||
    typeof algorithm !== "string" || typeof playbackStart !== "string" || typeof terminal !== "string" ||
    !isCount(moveCount) || moveCount === 0 || moveCount > descriptor.depth[1] || (auf !== null && !isOneOf(auf, ["U", "U'", "U2"] as const)) ||
    typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id) || typeof name !== "string" || !name.trim() || typeof notes !== "string" ||
    !isTimestamp(createdAt) || !isTimestamp(updatedAt) || createdAt > updatedAt) throw new Error("Invalid method algorithm fields.");
  const progress = parseProgress(value.progress);
  if (progress.latestAttemptAt && (progress.latestAttemptAt < createdAt || progress.latestAttemptAt > updatedAt)) throw new Error("Invalid attempt timestamp.");
  const entry: MethodAlgorithm = { goal: { method: descriptor.method, id: descriptor.id, version: descriptor.version }, coordinate,
    basis, inputFacelets, down, front, slot, frameColors: frameColors as MethodSource["frameColors"], algorithm, playbackStart,
    terminal, moveCount, auf, id, createdAt, updatedAt, name, notes, progress };
  replayMethodAlgorithm(entry);
  return entry;
}

export function exportMethods(entries: readonly MethodAlgorithm[]) {
  return JSON.stringify({ schemaId: METHOD_LIBRARY_SCHEMA, version: 1, entries }, null, 2);
}

function parseMethods(value: unknown) {
  if (!isRecord(value) || !hasFields(value, ["schemaId", "version", "entries"]) ||
    value.schemaId !== METHOD_LIBRARY_SCHEMA || value.version !== 1 || !Array.isArray(value.entries)) {
    throw new Error("Expected an AES Method Algorithm Library version 1 backup.");
  }
  const entries = value.entries.map(parseEntry);
  if (new Set(entries.map(entry => entry.id)).size !== entries.length || new Set(entries.map(identity)).size !== entries.length) {
    throw new Error("Backup contains duplicate method algorithms.");
  }
  return entries;
}

export function loadMethods(storage: LibraryStorage) {
  const raw = storage.getItem(METHOD_LIBRARY_KEY);
  return raw === null ? [] : parseMethods(JSON.parse(raw));
}
function write(storage: LibraryStorage, entries: MethodAlgorithm[]) {
  storage.setItem(METHOD_LIBRARY_KEY, exportMethods(entries));
  return entries;
}

export function saveMethodCandidate(storage: LibraryStorage, input: FixedInput, result: GoalResult, candidate: SubstepCandidate) {
  const { goal, facelets, basis, down, front, slot } = input;
  const descriptor = resolveGoal(goal);
  const prepared = prepareGoal(input);
  if (prepared.blocked) throw new Error(prepared.blocked);
  if (prepared.scope !== result.goalScope || candidate.moves.join(" ") !== candidate.algorithm) throw new Error("Candidate does not belong to this search.");
  const now = new Date().toISOString();
  const entry = parseEntry({
    goal, basis, down, front, slot, coordinate: descriptor.coordinate, inputFacelets: facelets, frameColors: result.frameColors,
    algorithm: candidate.algorithm, playbackStart: candidate.playback[0], terminal: candidate.playback.at(-1),
    moveCount: candidate.moves.length, auf: candidate.auf,
    id: crypto.randomUUID(), name: `${descriptor.label} · ${candidate.moves.length} ${candidate.moves.length === 1 ? "action" : "actions"}`, notes: "", createdAt: now, updatedAt: now,
    progress: { status: "New", attempts: 0, successes: 0, timedSuccesses: 0, bestTimeMs: null, latestAttemptAt: null },
  });
  const { playback } = replayMethodAlgorithm(entry);
  if (playback.length !== candidate.playback.length || playback.some((state, index) => state !== candidate.playback[index])) {
    throw new Error("Saved playback differs from the Solver candidate.");
  }
  const entries = loadMethods(storage);
  const duplicate = entries.find(existing => identity(existing) === identity(entry));
  if (duplicate) return { entry: duplicate, duplicate: true };
  write(storage, [...entries, entry]);
  return { entry, duplicate: false };
}

export function importMethods(storage: LibraryStorage, backup: unknown) {
  const imported = parseMethods(backup);
  const entries = loadMethods(storage);
  const keys = new Set(entries.map(identity));
  const ids = new Set(entries.map(entry => entry.id));
  let added = 0;
  for (const item of imported) {
    const key = identity(item);
    if (keys.has(key)) continue;
    while (ids.has(item.id)) item.id = crypto.randomUUID();
    entries.push(item);
    keys.add(key);
    ids.add(item.id);
    added++;
  }
  if (added) write(storage, entries);
  return { entries, added, skipped: imported.length - added };
}

function update(storage: LibraryStorage, id: string, change: (entry: MethodAlgorithm) => MethodAlgorithm) {
  const entries = loadMethods(storage);
  const index = entries.findIndex(entry => entry.id === id);
  if (index < 0) throw new Error("This algorithm is no longer in the library.");
  entries[index] = change(entries[index]);
  return write(storage, entries);
}
export function editMethod(storage: LibraryStorage, id: string, name: string, notes: string, status: LearningStatus) {
  if (!name.trim()) throw new Error("Enter an algorithm name.");
  return update(storage, id, entry => ({ ...entry, name: name.trim(), notes,
    updatedAt: updateTimestamp(entry), progress: { ...entry.progress, status } }));
}
export function deleteMethod(storage: LibraryStorage, id: string) {
  return write(storage, loadMethods(storage).filter(entry => entry.id !== id));
}
export function recordMethodAttempt(storage: LibraryStorage, id: string, success: boolean, elapsed: number | null) {
  return update(storage, id, entry => recordProgress(entry, success, elapsed));
}
