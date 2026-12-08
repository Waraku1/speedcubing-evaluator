import type { LibraryStorage, SavedAlgorithm } from "../algorithm-library/algorithmLibrary";
import { CUBE_FACES } from "../cube/executionNotation";
import { isExecutionProfileV1, type ExecutionProfileV1 } from "./contracts";
import { profileIdentityV1 } from "./simulate";

export const RESEARCH_STORAGE_KEY = "aes.executionResearch.v1";
const SCHEMA_ID = "AES_EXECUTION_RESEARCH";

type AlgorithmIdentity = Pick<SavedAlgorithm, "id" | "algorithm" | "inputFacelets" | "stage" | "slot" | "down" | "front">;
type ResearchFields = Readonly<{
  techniqueNotes: string | null;
  executionTimeMs: number | null;
  gripChanges: number | null;
  preparationBreaks: number | null;
}>;

export type ResearchObservationV1 = ResearchFields & Readonly<{
  id: string;
  algorithm: AlgorithmIdentity;
  profile: ExecutionProfileV1;
  profileId: string;
  observedAt: string;
  evidence: {
    techniqueNotes: "SELF_REPORTED" | "UNKNOWN";
    executionTimeMs: "SELF_REPORTED" | "UNKNOWN";
    gripChanges: "OBSERVED" | "UNKNOWN";
    preparationBreaks: "OBSERVED" | "UNKNOWN";
  };
}>;

function evidenceFor(values: ResearchFields): ResearchObservationV1["evidence"] {
  return {
    techniqueNotes: values.techniqueNotes === null ? "UNKNOWN" : "SELF_REPORTED",
    executionTimeMs: values.executionTimeMs === null ? "UNKNOWN" : "SELF_REPORTED",
    gripChanges: values.gripChanges === null ? "UNKNOWN" : "OBSERVED",
    preparationBreaks: values.preparationBreaks === null ? "UNKNOWN" : "OBSERVED",
  };
}

function nullableCount(value: unknown, min: number) {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= min);
}

function validFields(values: ResearchFields) {
  return (values.techniqueNotes === null || (typeof values.techniqueNotes === "string" && values.techniqueNotes.length <= 1500)) &&
    nullableCount(values.executionTimeMs, 1) && nullableCount(values.gripChanges, 0) &&
    nullableCount(values.preparationBreaks, 0) &&
    [values.techniqueNotes, values.executionTimeMs, values.gripChanges, values.preparationBreaks].some(value => value !== null);
}

function validObservation(value: unknown): value is ResearchObservationV1 {
  if (!value || typeof value !== "object") return false;
  const entry = value as ResearchObservationV1;
  if (typeof entry.id !== "string" || !isExecutionProfileV1(entry.profile) ||
    entry.profileId !== profileIdentityV1(entry.profile) || typeof entry.observedAt !== "string" ||
    !Number.isFinite(Date.parse(entry.observedAt)) || !validFields(entry) || !entry.evidence) return false;
  const expected = evidenceFor(entry);
  if (Object.entries(expected).some(([key, status]) => entry.evidence[key as keyof typeof expected] !== status)) return false;
  const identity = entry.algorithm;
  return Boolean(identity && typeof identity.id === "string" && typeof identity.algorithm === "string" &&
    typeof identity.inputFacelets === "string" && /^[URFDLB]{54}$/.test(identity.inputFacelets) &&
    CUBE_FACES.includes(identity.down) && CUBE_FACES.includes(identity.front) &&
    (identity.stage === "f2l" ? ["FR", "FL", "BR", "BL"].includes(identity.slot ?? "") :
      (identity.stage === "oll" || identity.stage === "pll") && identity.slot === null));
}

export function exportResearchObservations(entries: readonly ResearchObservationV1[]) {
  return JSON.stringify({ schemaId: SCHEMA_ID, version: 1, entries }, null, 2);
}

export function loadResearchObservations(storage: LibraryStorage): ResearchObservationV1[] {
  const raw = storage.getItem(RESEARCH_STORAGE_KEY);
  if (raw === null) return [];
  const parsed = JSON.parse(raw);
  if (parsed?.schemaId !== SCHEMA_ID || parsed.version !== 1 ||
    !Array.isArray(parsed.entries) || !parsed.entries.every(validObservation)) {
    throw new Error("Invalid local research observations.");
  }
  return parsed.entries;
}

export function appendResearchObservation(
  storage: LibraryStorage, entry: AlgorithmIdentity, profile: ExecutionProfileV1, fields: ResearchFields,
) {
  const { id, algorithm, inputFacelets, stage, slot, down, front } = entry;
  const values = { ...fields, techniqueNotes: fields.techniqueNotes?.trim() || null };
  const observation: ResearchObservationV1 = {
    ...values, id: crypto.randomUUID(), algorithm: { id, algorithm, inputFacelets, stage, slot, down, front }, profile,
    profileId: profileIdentityV1(profile), observedAt: new Date().toISOString(), evidence: evidenceFor(values),
  };
  if (!validObservation(observation)) throw new Error("Enter at least one valid research observation.");
  const entries = [...loadResearchObservations(storage), observation];
  storage.setItem(RESEARCH_STORAGE_KEY, exportResearchObservations(entries));
  return entries;
}
