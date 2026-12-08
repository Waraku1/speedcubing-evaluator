import type { CubeFace, ExecutionMove } from "../../cube/executionNotation";
import type { Hand, SolvingFrameV1 } from "../contracts";
import type { ClaimId, EvidenceKind, Fact } from "./evidence";

export const MODEL_V2 = "evidence-grounded-execution-v2";
export const CATALOG_V2 = "instructional-techniques-v2";
export const POLICY_V2 = "instructional-text-modeled-transitions-v2";
export const BEAM_WIDTH_V2 = 4;
export const STARTS_V2 = ["abstract-neutral", "front-thumbs", "unknown-grip"] as const;
export const V2_OBJECTIVES = [
  { key: "driveEngagements", label: "Drive Engagements" },
  { key: "gripChanges", label: "Grip Changes" },
  { key: "rotationMagnitude", label: "Rotation Magnitude (90° units)" },
  { key: "preparationEvents", label: "Preparation Events" },
] as const;
export const OBSERVATION_CHANNELS_V2 = [...V2_OBJECTIVES, { key: "contactChanges", label: "Contact Changes" }] as const;

export type ProfileV2 = Readonly<{
  model: typeof MODEL_V2; catalog: typeof CATALOG_V2; policy: typeof POLICY_V2; handPreference: Hand;
  start: typeof STARTS_V2[number];
}>;
export function profileV2(handPreference: Hand = "right", start: ProfileV2["start"] = "abstract-neutral"): ProfileV2 {
  return { model: MODEL_V2, catalog: CATALOG_V2, policy: POLICY_V2, handPreference, start };
}
export function isProfileV2(value: unknown): value is ProfileV2 {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<ProfileV2>;
  return p.model === MODEL_V2 && p.catalog === CATALOG_V2 && p.policy === POLICY_V2 &&
    (p.handPreference === "left" || p.handPreference === "right") && STARTS_V2.some(start => start === p.start);
}
export function profileIdentityV2(profile: ProfileV2) {
  return [profile.model, profile.catalog, profile.policy, profile.handPreference, profile.start].join("/");
}

export const DIGITS = [
  "L_THUMB", "L_INDEX", "L_MIDDLE", "L_RING", "L_LITTLE", "R_THUMB", "R_INDEX", "R_MIDDLE", "R_RING", "R_LITTLE",
] as const;
export type Digit = typeof DIGITS[number];
export type Contact = CubeFace | "NONE";
export type Role = "drive" | "support";
export type GripV2 = "neutral" | "top" | "front" | "bottom" | "slice";
export type FingerStateV2 = Readonly<{
  roles: Fact<readonly Role[]>;
  contact: Fact<Contact>;
  availability: Fact<"available" | "blocked">;
  support: Fact<"cube" | "none">;
}>;
export type HumanStateV2 = Readonly<{
  model: typeof MODEL_V2;
  frame: SolvingFrameV1;
  physicalCenters: readonly CubeFace[];
  grip: Fact<GripV2>;
  fingers: Readonly<Record<Digit, FingerStateV2>>;
  previousTechnique: string | null;
  preparation: Fact<"no-modeled-entry" | "repositioned">;
}>;

export type ChannelV2 = typeof OBSERVATION_CHANNELS_V2[number]["key"];
export type ObservationV2 = Readonly<{
  value: number | null;
  evidence: readonly EvidenceKind[];
  knownActions: number;
}>;
export type ObservationsV2 = Readonly<Record<ChannelV2, ObservationV2>>;
export type PrimitiveKind = "CONTACT" | "RELEASE" | "DRIVE" | "STABILIZE" | "REPOSITION" | "REORIENT";
export type PrimitiveSpec = Readonly<{
  kind: PrimitiveKind;
  digits: Fact<readonly Digit[]>;
  hand: Fact<Hand | "both">;
  contact: Fact<Contact>;
  detail: Fact<string>;
  turnUnits?: 1 | 2;
  blocksDrive?: boolean;
  supportsCube?: boolean;
}>;
export type TechniqueV2 = Readonly<{
  id: string; token: Fact<ExecutionMove>; grip: Fact<GripV2>; claims: readonly ClaimId[];
  hand: Fact<Hand | "both">; primitives: readonly PrimitiveSpec[]; assumption: string;
  unspecifiedPreparation?: ClaimId;
}>;
export type PrimitiveEventV2 = PrimitiveSpec & Readonly<{
  parentToken: ExecutionMove; techniqueId: string | null; before: HumanStateV2; after: HumanStateV2;
  observations: ObservationsV2;
}>;
export type TokenTraceV2 = Readonly<{
  token: ExecutionMove; technique: TechniqueV2 | null; events: readonly PrimitiveEventV2[];
  before: HumanStateV2; after: HumanStateV2; observations: ObservationsV2;
}>;
export type ExecutionTraceV2 = Readonly<{
  id: string; initial: HumanStateV2; steps: readonly TokenTraceV2[]; observations: ObservationsV2;
  claims: readonly ClaimId[];
}>;
export type SummaryV2 = Readonly<{
  profile: ProfileV2; comparisonIdentity: string; primaryId: string; observations: ObservationsV2;
  modeledActions: number; actionCount: number; unknownTechniques: readonly ExecutionMove[];
}>;
export type AnalysisV2 = SummaryV2 & Readonly<{ traces: readonly ExecutionTraceV2[] }>;
