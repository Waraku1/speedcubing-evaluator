import type { LibraryStorage, SavedAlgorithm } from "../../algorithm-library/algorithmLibrary";
import { MODEL_V2, isProfileV2, profileIdentityV2, type ProfileV2 } from "./contracts";

export const RESEARCH_STORAGE_KEY_V2 = "aes.executionResearch.v2";
const SCHEMA_ID = "AES_EXECUTION_RESEARCH";

type Identity = Pick<SavedAlgorithm, "id" | "algorithm" | "inputFacelets" | "stage" | "slot" | "down" | "front">;
type Fields = Readonly<{
  techniqueNotes: string | null; executionTimeMs: number | null; gripChanges: number | null; preparationEvents: number | null;
}>;
export type ResearchObservationV2 = Fields & Readonly<{
  id: string; algorithm: Identity; observedAt: string; model: typeof MODEL_V2; profile: ProfileV2; profileId: string;
  evidence: {
    techniqueNotes: "SELF_REPORTED" | "UNKNOWN"; executionTimeMs: "SELF_REPORTED" | "UNKNOWN";
    gripChanges: "OBSERVED" | "UNKNOWN"; preparationEvents: "OBSERVED" | "UNKNOWN";
  };
}>;

function evidenceFor(values: Fields): ResearchObservationV2["evidence"] {
  return {
    techniqueNotes: values.techniqueNotes === null ? "UNKNOWN" : "SELF_REPORTED",
    executionTimeMs: values.executionTimeMs === null ? "UNKNOWN" : "SELF_REPORTED",
    gripChanges: values.gripChanges === null ? "UNKNOWN" : "OBSERVED",
    preparationEvents: values.preparationEvents === null ? "UNKNOWN" : "OBSERVED",
  };
}

function count(value: unknown, min: number) {
  return value === null || (typeof value === "number" && Number.isSafeInteger(value) && value >= min);
}

function valid(value: unknown): value is ResearchObservationV2 {
  if (!value || typeof value !== "object") return false;
  const entry = value as ResearchObservationV2;
  if (entry.model !== MODEL_V2 || !isProfileV2(entry.profile) || entry.profileId !== profileIdentityV2(entry.profile) ||
    typeof entry.id !== "string" || typeof entry.observedAt !== "string" || !Number.isFinite(Date.parse(entry.observedAt)) ||
    !entry.algorithm || typeof entry.algorithm.id !== "string" || typeof entry.algorithm.algorithm !== "string" ||
    typeof entry.algorithm.inputFacelets !== "string" || !/^[URFDLB]{54}$/.test(entry.algorithm.inputFacelets) ||
    (entry.techniqueNotes !== null && (typeof entry.techniqueNotes !== "string" || entry.techniqueNotes.length > 1500)) ||
    !count(entry.executionTimeMs, 1) || !count(entry.gripChanges, 0) || !count(entry.preparationEvents, 0) ||
    [entry.techniqueNotes, entry.executionTimeMs, entry.gripChanges, entry.preparationEvents].every(field => field === null) ||
    !entry.evidence) return false;
  const evidence = evidenceFor(entry);
  return (Object.keys(evidence) as (keyof typeof evidence)[]).every(key => evidence[key] === entry.evidence[key]);
}

export function exportResearchV2(entries: readonly ResearchObservationV2[]) {
  return JSON.stringify({ schemaId: SCHEMA_ID, version: 2, entries }, null, 2);
}

export function loadResearchV2(storage: LibraryStorage): ResearchObservationV2[] {
  const raw = storage.getItem(RESEARCH_STORAGE_KEY_V2);
  if (raw === null) return [];
  const value = JSON.parse(raw);
  if (value?.schemaId !== SCHEMA_ID || value.version !== 2 || !Array.isArray(value.entries) || !value.entries.every(valid)) {
    throw new Error("Invalid local v2 research observations.");
  }
  return value.entries;
}

export function appendResearchV2(storage: LibraryStorage, entry: Identity, profile: ProfileV2, fields: Fields) {
  const { id, algorithm, inputFacelets, stage, slot, down, front } = entry;
  const values = { ...fields, techniqueNotes: fields.techniqueNotes?.trim() || null };
  const observation: ResearchObservationV2 = {
    ...values, id: crypto.randomUUID(), algorithm: { id, algorithm, inputFacelets, stage, slot, down, front },
    model: MODEL_V2, profile, profileId: profileIdentityV2(profile), observedAt: new Date().toISOString(),
    evidence: evidenceFor(values),
  };
  if (!valid(observation)) throw new Error("Enter at least one valid v2 research observation.");
  const entries = [...loadResearchV2(storage), observation];
  storage.setItem(RESEARCH_STORAGE_KEY_V2, exportResearchV2(entries));
  return entries;
}
