import type { LibraryStorage, SavedAlgorithm } from "../../algorithm-library/algorithmLibrary";
import { MODEL_21, isProfile21, identity21, type Profile21 } from "./contracts";

export const RESEARCH_STORAGE_KEY_21 = "aes.executionResearch.v2.1";
const SCHEMA_ID = "AES_EXECUTION_RESEARCH";

type Identity = Pick<SavedAlgorithm, "id" | "algorithm" | "inputFacelets" | "stage" | "slot" | "down" | "front">;
type Fields = Readonly<{
  techniqueNotes: string | null; executionTimeMs: number | null; driveEvents: number | null; gripChanges: number | null; preparationEvents: number | null;
}>;
export type ResearchObservation21 = Fields & Readonly<{
  id: string; algorithm: Identity; observedAt: string; model: typeof MODEL_21; profile: Profile21; profileId: string;
  evidence: {
    techniqueNotes: "SELF_REPORTED" | "UNKNOWN"; executionTimeMs: "SELF_REPORTED" | "UNKNOWN";
    driveEvents: "OBSERVED" | "UNKNOWN";
    gripChanges: "OBSERVED" | "UNKNOWN"; preparationEvents: "OBSERVED" | "UNKNOWN";
  };
}>;

function evidenceFor(values: Fields): ResearchObservation21["evidence"] {
  return {
    techniqueNotes: values.techniqueNotes === null ? "UNKNOWN" : "SELF_REPORTED",
    executionTimeMs: values.executionTimeMs === null ? "UNKNOWN" : "SELF_REPORTED",
    driveEvents: values.driveEvents === null ? "UNKNOWN" : "OBSERVED",
    gripChanges: values.gripChanges === null ? "UNKNOWN" : "OBSERVED",
    preparationEvents: values.preparationEvents === null ? "UNKNOWN" : "OBSERVED",
  };
}

function count(value: unknown, min: number) {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= min);
}

function valid(value: unknown): value is ResearchObservation21 {
  if (!value || typeof value !== "object") return false;
  const entry = value as ResearchObservation21;
  if (entry.model !== MODEL_21 || !isProfile21(entry.profile) || entry.profileId !== identity21(entry.profile) ||
    typeof entry.id !== "string" || typeof entry.observedAt !== "string" || !Number.isFinite(Date.parse(entry.observedAt)) ||
    !entry.algorithm || typeof entry.algorithm.id !== "string" || typeof entry.algorithm.algorithm !== "string" ||
    typeof entry.algorithm.inputFacelets !== "string" || !/^[URFDLB]{54}$/.test(entry.algorithm.inputFacelets) ||
    (entry.techniqueNotes !== null && (typeof entry.techniqueNotes !== "string" || entry.techniqueNotes.length > 1500)) ||
    !count(entry.executionTimeMs, 1) || !count(entry.driveEvents, 0) || !count(entry.gripChanges, 0) || !count(entry.preparationEvents, 0) ||
    [entry.techniqueNotes, entry.executionTimeMs, entry.driveEvents, entry.gripChanges, entry.preparationEvents].every(field => field === null) ||
    !entry.evidence) return false;
  const evidence = evidenceFor(entry);
  return (Object.keys(evidence) as (keyof typeof evidence)[]).every(key => evidence[key] === entry.evidence[key]);
}

export function exportResearch21(entries: readonly ResearchObservation21[]) {
  return JSON.stringify({ schemaId: SCHEMA_ID, version: "2.1", entries }, null, 2);
}

export function loadResearch21(storage: LibraryStorage): ResearchObservation21[] {
  const raw = storage.getItem(RESEARCH_STORAGE_KEY_21);
  if (raw === null) return [];
  const value = JSON.parse(raw);
  if (value?.schemaId !== SCHEMA_ID || value.version !== "2.1" || !Array.isArray(value.entries) || !value.entries.every(valid)) {
    throw new Error("Invalid local v2.1 research observations.");
  }
  return value.entries;
}

export function appendResearch21(storage: LibraryStorage, entry: Identity, profile: Profile21, fields: Fields) {
  const { id, algorithm, inputFacelets, stage, slot, down, front } = entry;
  const values = { ...fields, techniqueNotes: fields.techniqueNotes?.trim() || null };
  const observation: ResearchObservation21 = {
    ...values, id: crypto.randomUUID(), algorithm: { id, algorithm, inputFacelets, stage, slot, down, front },
    model: MODEL_21, profile, profileId: identity21(profile), observedAt: new Date().toISOString(),
    evidence: evidenceFor(values),
  };
  if (!valid(observation)) throw new Error("Enter at least one valid v2.1 research observation.");
  const entries = [...loadResearch21(storage), observation];
  storage.setItem(RESEARCH_STORAGE_KEY_21, exportResearch21(entries));
  return entries;
}
