import type { CubeFace, ExecutionMove } from "../../cube/executionNotation";
import type { Hand, SolvingFrameV1 } from "../contracts";
import { STARTS_V2, type Digit, type ObservationV2, type PrimitiveKind, type Role } from "../v2/contracts";
import type { Claim21, Fact21 } from "./evidence";

export const MODEL_21 = "evidence-grounded-execution-v2.1";
export const CATALOG_21 = "instructional-wrist-techniques-v2.1";
export const POLICY_21 = "explicit-grip-compatibility-v2.1";
export const BEAM_POLICY_21 = "primary-and-compatible-state-diversity-width4-v2.1";
export const OBSERVATION_POLICY_21 = "independent-drive-and-explicit-preparation-v2.1";
export const EVIDENCE_POLICY_21 = "instructional-fields-and-hypothetical-grips-v2.1";

export type Profile21 = Readonly<{
  model: typeof MODEL_21; catalog: typeof CATALOG_21; policy: typeof POLICY_21;
  beamPolicy: typeof BEAM_POLICY_21; observations: typeof OBSERVATION_POLICY_21; evidence: typeof EVIDENCE_POLICY_21;
  handPreference: Hand; start: typeof STARTS_V2[number];
}>;
export function profile21(handPreference: Hand = "right", start: Profile21["start"] = "abstract-neutral"): Profile21 {
  return { model: MODEL_21, catalog: CATALOG_21, policy: POLICY_21, beamPolicy: BEAM_POLICY_21,
    observations: OBSERVATION_POLICY_21, evidence: EVIDENCE_POLICY_21, handPreference, start };
}
export function isProfile21(value: unknown): value is Profile21 {
  if (!value || typeof value !== "object") return false;
  const p = value as Partial<Profile21>;
  return p.model === MODEL_21 && p.catalog === CATALOG_21 && p.policy === POLICY_21 && p.beamPolicy === BEAM_POLICY_21 &&
    p.observations === OBSERVATION_POLICY_21 && p.evidence === EVIDENCE_POLICY_21 &&
    (p.handPreference === "left" || p.handPreference === "right") && STARTS_V2.some(start => start === p.start);
}
export function identity21(p: Profile21) {
  return [p.model, p.catalog, p.policy, p.beamPolicy, p.observations, p.evidence, p.handPreference, p.start].join("/");
}

export const V21_OBJECTIVES = [
  { key: "driveEvents", label: "Drive Events" }, { key: "gripChanges", label: "Grip Changes" },
  { key: "rotationMagnitude", label: "Rotation Magnitude (90° units)" }, { key: "preparationEvents", label: "Preparation Events" },
] as const;
export const CHANNELS_21 = [
  ...V21_OBJECTIVES, { key: "fingerEngagements", label: "Finger Drive Engagements" },
  { key: "wristEvents", label: "Wrist Drive Events" }, { key: "handEvents", label: "Hand Drive Events" },
  { key: "contactChanges", label: "Contact Changes" },
] as const;
export type Channel21 = typeof CHANNELS_21[number]["key"];
export type Observations21 = Readonly<Record<Channel21, ObservationV2>>;
export type Mechanism = "FINGER_DRIVE" | "WRIST_DRIVE" | "HAND_DRIVE" | "COMBINED_DRIVE" | "UNKNOWN";
export type Capability = "top" | "front" | "bottom" | "slice" | "back" | "right-wrist" | "left-wrist";
export type Hold = "neutral" | "front-access" | "bottom-access" | "slice-access" | "back-access" | "right-side" | "left-side";
export type WristPhase = "positive-ready" | "negative-ready";
export type Contact21 = CubeFace | "NONE" | "R-bottom-edge" | "R-top-pieces" | "L-bottom-edge" | "L-top-pieces";
export type Compatibility21 = "COMPATIBLE" | "CONFLICT" | "UNKNOWN";

export type Finger21 = Readonly<{
  roles: Fact21<readonly Role[]>;
  contact: Fact21<Contact21>;
  availability: Fact21<"available" | "blocked">;
  support: Fact21<"cube" | "none">;
}>;
export type State21 = Readonly<{
  frame: SolvingFrameV1;
  physicalCenters: readonly CubeFace[];
  hold: Fact21<Hold>;
  capabilities: readonly Capability[];
  hands: Readonly<Record<Hand, Fact21<readonly ("acting" | "supporting")[]>>>;
  wrist: Readonly<Record<Hand, Fact21<WristPhase>>>;
  fingers: Readonly<Record<Digit, Finger21>>;
  previousTechnique: string | null;
  previousMechanism: Mechanism | null;
}>;

export type Primitive21 = Readonly<{
  kind: PrimitiveKind;
  hand: Fact21<Hand | "both">;
  digits: Fact21<readonly Digit[]>;
  supportDigits: Fact21<readonly Digit[]>;
  contact: Fact21<Contact21>;
  detail: Fact21<string>;
  mechanism?: Fact21<Mechanism>;
  turnUnits?: 1 | 2;
  direction?: Fact21<"CW" | "CCW">;
  blocksDrive?: boolean;
  supportsCube?: boolean;
}>;
export type Technique21 = Readonly<{
  id: string;
  token: ExecutionMove;
  capability: Capability;
  claims: readonly Claim21[];
  hand: Fact21<Hand | "both">;
  supportingHand?: Fact21<Hand>;
  requiredWrist?: { hand: Hand; phase: Fact21<WristPhase> };
  resultingWrist?: { hand: Hand; phase: Fact21<WristPhase> };
  primitives: readonly Primitive21[];
  assumption: string;
  unspecifiedPreparation?: boolean;
  context?: { notation: string; index: number; previous?: readonly string[] };
}>;
export type Event21 = Primitive21 & Readonly<{
  before: State21; after: State21; parentToken: ExecutionMove; techniqueId: string | null;
  observations: Observations21; invalidatedContacts?: readonly Digit[];
}>;
export type Step21 = Readonly<{
  token: ExecutionMove; technique: Technique21 | null; compatibility: Compatibility21; compatibilityReason: string;
  before: State21; after: State21; events: readonly Event21[]; observations: Observations21;
}>;
export type Trace21 = Readonly<{
  id: string; initial: State21; steps: readonly Step21[]; observations: Observations21; claims: readonly Claim21[];
}>;
export type Summary21 = Readonly<{
  profile: Profile21; comparisonIdentity: string; primaryId: string; observations: Observations21;
  modeledActions: number; actionCount: number; unknownTechniques: readonly ExecutionMove[];
}>;
export type Analysis21 = Summary21 & Readonly<{ traces: readonly Trace21[] }>;
