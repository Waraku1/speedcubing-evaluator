import {
  ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSolved, isF2LSlotSolved, isOLLSolved,
  type F2LSlot,
} from "../cfop-solver/detection";
import { finalAuf, replayExecution, selectFrame } from "../cfop-solver/substep-frame";
import { invertExecutionMove, isRotationMove, parseExecutionAlgorithm, parseExecutionMove, type ExecutionMove, type ExecutionTurn } from "../cube/executionNotation";
import {
  CUBE_FACES, type CubeFace, type SearchStage,
  type SubstepCandidate, type SubstepRequest, type SubstepResult,
} from "../cfop-solver/substep-types";
import { SOLVED_STATE } from "../cube/moves";

export const LIBRARY_STORAGE_KEY = "aes.algorithmLibrary.v1";
const SCHEMA_ID = "AES_ALGORITHM_LIBRARY";
export const LEARNING_STATUSES = ["New", "Learning", "Mastered"] as const;
export type LearningStatus = (typeof LEARNING_STATUSES)[number];

export type Progress = {
  status: LearningStatus;
  attempts: number;
  successes: number;
  timedSuccesses: number;
  bestTimeMs: number | null;
  latestAttemptAt: string | null;
};

type AlgorithmSource = {
  stage: SearchStage;
  slot: F2LSlot | null;
  inputFacelets: string;
  down: CubeFace;
  front: CubeFace;
  frameColors: Record<CubeFace, CubeFace>;
  algorithm: string;
  auf: ExecutionTurn | null;
  playbackStart: string;
  moveCount: number; // V1 counts physical notation tokens, one per action.
};

export type SavedAlgorithm = AlgorithmSource & {
  id: string;
  name: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  progress: Progress;
};

export type LibraryStorage = Pick<Storage, "getItem" | "setItem">;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function hasFields(value: Record<string, unknown>, fields: readonly string[]) {
  return Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

export function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return allowed.some(option => option === value);
}

export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value;
}

export function parseProgress(value: unknown): Progress {
  if (!isRecord(value) || !hasFields(value, [
    "status", "attempts", "successes", "timedSuccesses", "bestTimeMs", "latestAttemptAt",
  ])) throw new Error("Invalid learning progress.");
  const { status, attempts, successes, timedSuccesses, bestTimeMs, latestAttemptAt } = value;
  if (!isOneOf(status, LEARNING_STATUSES) || !isCount(attempts) || !isCount(successes) ||
    !isCount(timedSuccesses) || successes > attempts || timedSuccesses > successes ||
    (timedSuccesses === 0 ? bestTimeMs !== null : !isCount(bestTimeMs) || bestTimeMs === 0) ||
    (attempts === 0 ? latestAttemptAt !== null : !isTimestamp(latestAttemptAt))) {
    throw new Error("Invalid learning progress.");
  }
  return {
    status, attempts, successes, timedSuccesses,
    bestTimeMs: typeof bestTimeMs === "number" ? bestTimeMs : null,
    latestAttemptAt: typeof latestAttemptAt === "string" ? latestAttemptAt : null,
  };
}

export function replaySavedAlgorithm(source: AlgorithmSource) {
  const { state, frameColors } = selectFrame(source.inputFacelets, source.down, source.front);
  if (state !== source.playbackStart || CUBE_FACES.some(face => frameColors[face] !== source.frameColors[face])) {
    throw new Error("Playback start and frame must match the original cube.");
  }

  const moves = parseExecutionAlgorithm(source.algorithm);
  if (moves.length !== source.moveCount || !moves.length) {
    throw new Error("Invalid algorithm action count.");
  }

  const replay = replayExecution(state, moves);
  const auf = source.stage === "pll" ? finalAuf(replay) : null;
  if (source.auf !== auf) throw new Error("Invalid final AUF.");

  const final = replay.finalState;
  let verified: boolean;
  if (source.stage === "f2l") {
    const slot = source.slot;
    verified = slot !== null && isAlignedCrossSolved(state).solved && isAlignedCrossSolved(final).solved &&
      !isF2LSlotSolved(state, slot) && isF2LSlotSolved(final, slot) &&
      ALL_F2L_SLOTS.every(other => !isF2LSlotSolved(state, other) || isF2LSlotSolved(final, other));
  } else {
    verified = source.slot === null && isF2LSolved(state).solved && (source.stage === "oll"
      ? !isOLLSolved(state) && isF2LSolved(final).solved && isOLLSolved(final)
      : state !== SOLVED_STATE && isOLLSolved(state) && final === SOLVED_STATE);
  }
  if (!verified) throw new Error("Playback does not achieve the saved CFOP goal.");

  return replay;
}

function parseAlgorithm(value: unknown): SavedAlgorithm {
  if (!isRecord(value) || !hasFields(value, [
    "id", "name", "notes", "createdAt", "updatedAt", "progress", "stage", "slot",
    "inputFacelets", "down", "front", "frameColors", "algorithm", "auf", "playbackStart", "moveCount",
  ])) throw new Error("Invalid algorithm entry.");
  const {
    id, name, notes, createdAt, updatedAt, progress: rawProgress,
    stage, slot, inputFacelets, down, front, frameColors, algorithm, auf, playbackStart, moveCount,
  } = value;
  if (typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id) ||
    typeof name !== "string" || !name.trim() || typeof notes !== "string" ||
    !isTimestamp(createdAt) || !isTimestamp(updatedAt) || updatedAt < createdAt ||
    !isOneOf(stage, ["f2l", "oll", "pll"]) ||
    (stage === "f2l" ? !isOneOf(slot, ALL_F2L_SLOTS) : slot !== null) ||
    typeof inputFacelets !== "string" || !isOneOf(down, CUBE_FACES) || !isOneOf(front, CUBE_FACES) ||
    !isRecord(frameColors) || !hasFields(frameColors, CUBE_FACES) || typeof algorithm !== "string" ||
    typeof playbackStart !== "string" || !isCount(moveCount) || moveCount === 0) {
    throw new Error("Invalid algorithm fields.");
  }
  const { U, R, F, D, L, B } = frameColors;
  if (!isOneOf(U, CUBE_FACES) || !isOneOf(R, CUBE_FACES) || !isOneOf(F, CUBE_FACES) ||
    !isOneOf(D, CUBE_FACES) || !isOneOf(L, CUBE_FACES) || !isOneOf(B, CUBE_FACES)) {
    throw new Error("Invalid frame colors.");
  }
  const progress = parseProgress(rawProgress);
  if (progress.latestAttemptAt && (progress.latestAttemptAt < createdAt || progress.latestAttemptAt > updatedAt)) {
    throw new Error("Invalid latest attempt timestamp.");
  }
  const finalTurn = auf === null ? null : parseExecutionMove(auf);
  if (finalTurn !== null && isRotationMove(finalTurn)) throw new Error("Invalid final AUF.");
  const entry: SavedAlgorithm = {
    id, name, notes, createdAt, updatedAt, progress,
    stage, slot: isOneOf(slot, ALL_F2L_SLOTS) ? slot : null,
    inputFacelets, down, front, frameColors: { U, R, F, D, L, B },
    algorithm: parseExecutionAlgorithm(algorithm).join(" "), auf: finalTurn, playbackStart, moveCount,
  };
  replaySavedAlgorithm(entry);
  return entry;
}

function identity(entry: AlgorithmSource): string {
  return JSON.stringify([entry.algorithm, entry.inputFacelets, entry.stage, entry.slot, entry.down, entry.front]);
}

export function exportLibrary(entries: readonly SavedAlgorithm[]): string {
  return JSON.stringify({ schemaId: SCHEMA_ID, version: 1, entries }, null, 2);
}

function parseLibrary(json: string): SavedAlgorithm[] {
  const value: unknown = JSON.parse(json);
  if (!isRecord(value) || !hasFields(value, ["schemaId", "version", "entries"]) || value.schemaId !== SCHEMA_ID || value.version !== 1 || !Array.isArray(value.entries)) {
    throw new Error("Expected an AES Algorithm Library version 1 backup.");
  }
  const entries = value.entries.map(parseAlgorithm);
  if (new Set(entries.map(entry => entry.id)).size !== entries.length ||
    new Set(entries.map(identity)).size !== entries.length) {
    throw new Error("Backup contains duplicate records.");
  }
  return entries;
}

export function loadLibrary(storage: LibraryStorage): SavedAlgorithm[] {
  const json = storage.getItem(LIBRARY_STORAGE_KEY);
  return json === null ? [] : parseLibrary(json);
}

function writeLibrary(storage: LibraryStorage, entries: SavedAlgorithm[]) {
  try {
    storage.setItem(LIBRARY_STORAGE_KEY, exportLibrary(entries));
  } catch {
    throw new Error("Could not write to browser storage. Your changes were not saved.");
  }
  return entries;
}

/** Serialize browser writes across tabs where Web Locks is available. */
export async function withLibraryStorage<T>(update: (storage: LibraryStorage) => T, storageKey = LIBRARY_STORAGE_KEY): Promise<T> {
  const write = () => update(window.localStorage);
  return navigator.locks ? navigator.locks.request(storageKey, write) : write();
}

export function saveSolverCandidate(
  storage: LibraryStorage,
  context: Pick<SubstepRequest, "facelets" | "stage" | "slot" | "down" | "front">,
  frameColors: SubstepResult["frameColors"],
  candidate: SubstepCandidate,
) {
  const { stage, slot, facelets, down, front } = context;
  const source: AlgorithmSource = {
    stage, slot: stage === "f2l" ? slot : null, inputFacelets: facelets, down, front, frameColors,
    algorithm: candidate.algorithm, auf: candidate.auf, playbackStart: candidate.playback[0],
    moveCount: candidate.moves.length,
  };
  const entries = loadLibrary(storage);
  const existing = entries.find(entry => identity(entry) === identity(source));
  if (existing) return { entry: existing, duplicate: true };

  const replay = replaySavedAlgorithm(source);
  if (candidate.playback.length !== replay.playback.length ||
    replay.playback.some((state, index) => state !== candidate.playback[index]) ||
    candidate.moves.join(" ") !== source.algorithm) {
    throw new Error("Playback differs from the Solver candidate.");
  }
  const now = new Date().toISOString();
  const entry: SavedAlgorithm = {
    ...source, id: crypto.randomUUID(), name: [stage.toUpperCase(), source.slot, `${source.moveCount} actions`].filter(Boolean).join(" · "),
    notes: "", createdAt: now, updatedAt: now,
    progress: { status: "New", attempts: 0, successes: 0, timedSuccesses: 0, bestTimeMs: null, latestAttemptAt: null },
  };
  writeLibrary(storage, [...entries, entry]);
  return { entry, duplicate: false };
}

export function importLibrary(storage: LibraryStorage, json: string) {
  const imported = parseLibrary(json);
  const entries = loadLibrary(storage);
  const identities = new Set(entries.map(identity));
  const ids = new Set(entries.map(entry => entry.id));
  let skipped = 0;
  let reassigned = 0;
  for (const entry of imported) {
    const key = identity(entry);
    if (identities.has(key)) {
      skipped++;
      continue;
    }
    if (ids.has(entry.id)) {
      do { entry.id = crypto.randomUUID(); } while (ids.has(entry.id));
      reassigned++;
    }
    entries.push(entry);
    identities.add(key);
    ids.add(entry.id);
  }
  if (skipped < imported.length) writeLibrary(storage, entries);
  return { entries, added: imported.length - skipped, skipped, reassigned };
}

function updateEntry(storage: LibraryStorage, id: string, update: (entry: SavedAlgorithm) => SavedAlgorithm) {
  const entries = loadLibrary(storage);
  const index = entries.findIndex(entry => entry.id === id);
  if (index < 0) throw new Error("This algorithm is no longer in the library.");
  entries[index] = update(entries[index]);
  return writeLibrary(storage, entries);
}

export function updateTimestamp(entry: { updatedAt: string }): string {
  const now = new Date().toISOString();
  return now < entry.updatedAt ? entry.updatedAt : now;
}

export function editAlgorithm(storage: LibraryStorage, id: string, name: string, notes: string, status: LearningStatus) {
  if (!name.trim()) throw new Error("Enter an algorithm name.");
  return updateEntry(storage, id, entry => ({
    ...entry, name: name.trim(), notes, updatedAt: updateTimestamp(entry), progress: { ...entry.progress, status },
  }));
}

export function deleteAlgorithm(storage: LibraryStorage, id: string) {
  return writeLibrary(storage, loadLibrary(storage).filter(entry => entry.id !== id));
}

export function setupSequence(moves: readonly ExecutionMove[]): string {
  return [...moves].reverse().map(invertExecutionMove).join(" ");
}

export function attemptDurationMs(startedAt: number, stoppedAt: number) {
  return Math.max(1, Math.round(stoppedAt - startedAt));
}

export function recordProgress<T extends Pick<SavedAlgorithm, "progress" | "updatedAt">>(entry: T, success: boolean, timeMs: number | null): T {
  if (timeMs !== null && (!isCount(timeMs) || timeMs === 0)) throw new Error("Invalid attempt duration.");
  const { progress } = entry;
  if (!Number.isSafeInteger(progress.attempts + 1)) throw new Error("Attempt count is at its storage limit.");
  const now = updateTimestamp(entry);
  return {
    ...entry,
    updatedAt: now,
    progress: {
      ...progress,
      attempts: progress.attempts + 1,
      successes: progress.successes + Number(success),
      timedSuccesses: progress.timedSuccesses + Number(success && timeMs !== null),
      bestTimeMs: success && timeMs !== null ? Math.min(progress.bestTimeMs ?? timeMs, timeMs) : progress.bestTimeMs,
      latestAttemptAt: now,
    },
  };
}

export function recordAttempt(storage: LibraryStorage, id: string, success: boolean, timeMs: number | null) {
  if (timeMs !== null && (!isCount(timeMs) || timeMs === 0)) throw new Error("Invalid attempt duration.");
  return updateEntry(storage, id, entry => recordProgress(entry, success, timeMs));
}
