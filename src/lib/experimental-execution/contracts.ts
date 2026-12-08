import type { CubeFace, ExecutionMove } from "../cube/executionNotation";

export const EXECUTION_MODEL_V1 = "stateful-execution-v1";
export const TECHNIQUE_CATALOG_V1 = "abstract-techniques-v1";
export const SELECTION_POLICY_V1 = "reuse-compatible-grip-v1";
export const OBSERVATION_POLICY_V1 = "explicit-events-per-channel-v1";
export const STARTING_GRIPS = ["neutral", "left-anchor", "right-anchor"] as const;

export type Evidence = "OBSERVED" | "SELF_REPORTED" | "MODEL_ASSUMPTION" | "UNKNOWN";
export type Hand = "left" | "right";
export type Finger = `${"L" | "R"}_${"THUMB" | "INDEX" | "MIDDLE"}`;
export type Grip = (typeof STARTING_GRIPS)[number] | "front-ready" | "wide-support" | "rotation-support";
export type FingerRole = "available" | "supporting" | "acting" | "UNKNOWN";

export type ExecutionProfileV1 = Readonly<{
  model: typeof EXECUTION_MODEL_V1;
  catalog: typeof TECHNIQUE_CATALOG_V1;
  policy: typeof SELECTION_POLICY_V1;
  observationPolicy: typeof OBSERVATION_POLICY_V1;
  handPreference: Hand;
  initialGrip: (typeof STARTING_GRIPS)[number];
}>;

export function executionProfileV1(handPreference: Hand = "right", initialGrip: ExecutionProfileV1["initialGrip"] = "neutral"): ExecutionProfileV1 {
  return {
    model: EXECUTION_MODEL_V1, catalog: TECHNIQUE_CATALOG_V1, policy: SELECTION_POLICY_V1,
    observationPolicy: OBSERVATION_POLICY_V1, handPreference, initialGrip,
  };
}

export function isExecutionProfileV1(value: unknown): value is ExecutionProfileV1 {
  if (typeof value !== "object" || value === null) return false;
  const profile = value as Partial<ExecutionProfileV1>;
  return profile.model === EXECUTION_MODEL_V1 && profile.catalog === TECHNIQUE_CATALOG_V1 &&
    profile.policy === SELECTION_POLICY_V1 && profile.observationPolicy === OBSERVATION_POLICY_V1 &&
    (profile.handPreference === "left" || profile.handPreference === "right") &&
    STARTING_GRIPS.some(grip => grip === profile.initialGrip);
}

export type SolvingFrameV1 = Readonly<{
  down: CubeFace;
  front: CubeFace;
  colors: Readonly<Record<CubeFace, CubeFace>>;
}>;

export type ExperimentalHumanStateV1 = Readonly<{
  version: typeof EXECUTION_MODEL_V1;
  initialFrame: SolvingFrameV1;
  physicalOrientation: readonly CubeFace[];
  grip: Grip | "UNKNOWN";
  activeHand: Hand | "both" | "UNKNOWN" | null;
  fingerRoles: Readonly<Record<Finger, FingerRole>>;
  availableFingers: readonly Finger[] | null;
  readiness: "ready" | "UNKNOWN";
  previousTechnique: string | "UNKNOWN" | null;
  evidence: "MODEL_ASSUMPTION" | "UNKNOWN";
  assumption: string;
}>;

export type ExecutionTechniqueV1 = Readonly<{
  id: string;
  compatibleMoves: readonly ExecutionMove[];
  requiredGrip: Grip;
  resultingGrip: Grip;
  actingHand: Hand | "both";
  fingers: readonly Finger[] | null;
  preparationOnGripEntry: string | null;
  frameChange: "verified-playback";
  evidence: "MODEL_ASSUMPTION";
  assumption: string;
}>;

export const EVENT_OBJECTIVES = [
  { key: "fingerEngagements", label: "Finger Engagements" },
  { key: "gripChanges", label: "Grip Changes" },
  { key: "rotationMagnitude", label: "Rotation Magnitude (90° units)" },
  { key: "preparationBreaks", label: "Preparation Breaks" },
] as const;
export type ObservationChannel = (typeof EVENT_OBJECTIVES)[number]["key"];

export type ExecutionObservationV1 = Readonly<
  { status: Exclude<Evidence, "UNKNOWN">; value: number } | { status: "UNKNOWN"; value: null }
>;
export type ExecutionObservationsV1 = Readonly<Record<ObservationChannel, ExecutionObservationV1>>;

export type ExecutionEventV1 =
  | { kind: "finger-engagement"; finger: Finger }
  | { kind: "grip-change"; from: Grip; to: Grip }
  | { kind: "preparation"; description: string }
  | { kind: "rotation"; move: ExecutionMove; quarterTurns: 1 | 2 };

export type ExperimentalTransitionV1 = Readonly<{
  version: typeof EXECUTION_MODEL_V1;
  move: ExecutionMove;
  before: ExperimentalHumanStateV1;
  after: ExperimentalHumanStateV1;
  technique: ExecutionTechniqueV1 | null;
  events: readonly Readonly<ExecutionEventV1>[];
  observations: ExecutionObservationsV1;
}>;

export type ExecutionTraceV1 = Readonly<{
  version: typeof EXECUTION_MODEL_V1;
  initial: ExperimentalHumanStateV1;
  transitions: readonly ExperimentalTransitionV1[];
}>;

export type ExperimentalSummaryV1 = Readonly<{
  profile: ExecutionProfileV1;
  comparisonIdentity: string;
  observations: ExecutionObservationsV1;
  coverage: Readonly<Record<ObservationChannel, number>>;
  actionCount: number;
  modeledActions: number;
  unknownTechniques: readonly ExecutionMove[];
}>;

export type ExperimentalAnalysisResultV1 = ExperimentalSummaryV1 & Readonly<{ trace: ExecutionTraceV1 }>;
