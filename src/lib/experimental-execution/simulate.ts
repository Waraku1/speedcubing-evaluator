import { CUBE_FACES, isRotationMove, type CubeFace, type ExecutionMove } from "../cube/executionNotation";
import {
  EVENT_OBJECTIVES, EXECUTION_MODEL_V1, isExecutionProfileV1, type ExecutionEventV1,
  type ExecutionObservationV1, type ExecutionObservationsV1, type ExecutionProfileV1, type ExecutionTechniqueV1,
  type ExperimentalAnalysisResultV1, type ExperimentalHumanStateV1, type ExperimentalSummaryV1,
  type ExperimentalTransitionV1, type Finger, type FingerRole, type Grip, type SolvingFrameV1,
} from "./contracts";
import { compatibleTechniques } from "./techniques";

type PhysicalReplay = Readonly<{ moves: readonly ExecutionMove[]; playback: readonly string[] }>;
const FINGERS: readonly Finger[] = ["L_THUMB", "L_INDEX", "L_MIDDLE", "R_THUMB", "R_INDEX", "R_MIDDLE"];
const CENTER_INDEXES = [4, 13, 22, 31, 40, 49];
const UNKNOWN = { status: "UNKNOWN", value: null } as const;
const modeled = (value: number): ExecutionObservationV1 => ({ status: "MODEL_ASSUMPTION", value });

function orientation(facelets: string, frame: SolvingFrameV1): CubeFace[] {
  return CENTER_INDEXES.map(index => {
    const face = CUBE_FACES.find(symbol => symbol === facelets[index]);
    if (!face) throw new Error("Invalid execution replay centers.");
    return frame.colors[face];
  });
}

export function profileIdentityV1(profile: ExecutionProfileV1) {
  return [profile.model, profile.catalog, profile.policy, profile.observationPolicy,
    profile.handPreference, profile.initialGrip].join("/");
}

export function executionComparisonIdentityV1(profile: ExecutionProfileV1, frame: SolvingFrameV1, initial: readonly CubeFace[]) {
  return JSON.stringify([profileIdentityV1(profile), frame.down, frame.front, CUBE_FACES.map(face => frame.colors[face]), initial]);
}

function fingerState(grip: Grip | "UNKNOWN", acting: readonly Finger[] | null) {
  const support = grip === "left-anchor" ? "L_THUMB" : grip === "right-anchor" ? "R_THUMB" : null;
  const fingerRoles = Object.fromEntries(FINGERS.map(finger => {
    const role: FingerRole = grip === "UNKNOWN" ? "UNKNOWN" : finger === support ? "supporting" :
      acting === null ? "UNKNOWN" : acting.includes(finger) ? "acting" : "available";
    return [finger, role];
  })) as Record<Finger, FingerRole>;
  const availableFingers = acting === null || grip === "UNKNOWN" ? null : FINGERS.filter(finger => finger !== support);
  return { fingerRoles, availableFingers };
}

function selectTechnique(before: ExperimentalHumanStateV1, move: ExecutionMove, profile: ExecutionProfileV1) {
  const entries = compatibleTechniques(move);
  const reusable = entries.filter(entry => entry.requiredGrip === before.grip &&
    entry.fingers !== null && entry.fingers.every(finger => before.availableFingers?.includes(finger)));
  const choices = reusable.length ? reusable : entries;
  return choices.find(entry => entry.actingHand === profile.handPreference) ??
    choices.find(entry => entry.actingHand === before.activeHand) ?? choices[0] ?? null;
}

function transition(
  before: ExperimentalHumanStateV1,
  move: ExecutionMove,
  physicalOrientation: readonly CubeFace[],
  technique: ExecutionTechniqueV1 | null,
): ExperimentalTransitionV1 {
  const events: ExecutionEventV1[] = [];
  const quarterTurns = isRotationMove(move) ? (move.endsWith("2") ? 2 : 1) : 0;

  const grip = technique?.resultingGrip ?? "UNKNOWN";
  const turningFingers = technique?.fingers ?? null;
  const after: ExperimentalHumanStateV1 = {
    ...before, physicalOrientation, grip, ...fingerState(grip, turningFingers),
    activeHand: technique?.actingHand ?? "UNKNOWN", readiness: technique ? "ready" : "UNKNOWN",
    previousTechnique: technique?.id ?? "UNKNOWN", evidence: technique?.evidence ?? "UNKNOWN",
    assumption: technique?.assumption ?? "No technique is specified for this action.",
  };

  if (!technique) {
    if (quarterTurns) events.push({ kind: "rotation", move, quarterTurns });
    return { version: EXECUTION_MODEL_V1, move, before, after, technique, events,
      observations: { fingerEngagements: UNKNOWN, gripChanges: UNKNOWN,
        rotationMagnitude: modeled(quarterTurns), preparationBreaks: UNKNOWN } };
  }

  const entryKnown = before.grip !== "UNKNOWN";
  const needsEntry = before.grip !== technique.requiredGrip;
  let gripChanges = 0;
  let preparationBreaks = 0;
  if (before.grip !== "UNKNOWN" && needsEntry) {
    events.push({ kind: "grip-change", from: before.grip, to: technique.requiredGrip });
    gripChanges++;
    if (technique.preparationOnGripEntry) {
      events.push({ kind: "preparation", description: technique.preparationOnGripEntry });
      preparationBreaks++;
    }
  }
  for (const finger of turningFingers ?? []) events.push({ kind: "finger-engagement", finger });
  if (quarterTurns) events.push({ kind: "rotation", move, quarterTurns });
  if (technique.requiredGrip !== grip) {
    events.push({ kind: "grip-change", from: technique.requiredGrip, to: technique.resultingGrip });
    gripChanges++;
  }
  return {
    version: EXECUTION_MODEL_V1, move, before, after, technique, events,
    observations: {
      fingerEngagements: turningFingers === null ? UNKNOWN : modeled(turningFingers.length),
      gripChanges: entryKnown ? modeled(gripChanges) : UNKNOWN,
      rotationMagnitude: modeled(quarterTurns),
      preparationBreaks: entryKnown || !technique.preparationOnGripEntry ? modeled(preparationBreaks) : UNKNOWN,
    },
  };
}

export function analyzeExecutionV1(replay: PhysicalReplay, frame: SolvingFrameV1, profile: ExecutionProfileV1, withTrace: true): ExperimentalAnalysisResultV1;
export function analyzeExecutionV1(replay: PhysicalReplay, frame: SolvingFrameV1, profile: ExecutionProfileV1): ExperimentalSummaryV1;
export function analyzeExecutionV1(replay: PhysicalReplay, frame: SolvingFrameV1, profile: ExecutionProfileV1, withTrace = false) {
  if (!isExecutionProfileV1(profile)) throw new Error("Unsupported execution profile.");
  if (replay.playback.length !== replay.moves.length + 1) throw new Error("Execution analysis requires verified playback.");
  const initial: ExperimentalHumanStateV1 = {
    version: EXECUTION_MODEL_V1, initialFrame: frame, physicalOrientation: orientation(replay.playback[0], frame),
    grip: profile.initialGrip, ...fingerState(profile.initialGrip, []), activeHand: null,
    readiness: "ready", previousTechnique: null, evidence: "MODEL_ASSUMPTION",
    assumption: "Declared starting grip; readiness and support roles are assumed.",
  };
  const totals = { fingerEngagements: 0, gripChanges: 0, rotationMagnitude: 0, preparationBreaks: 0 };
  const coverage = { ...totals };
  const transitions: ExperimentalTransitionV1[] = [];
  const unknownTechniques = new Set<ExecutionMove>();
  let modeledActions = 0;
  let before = initial;
  for (const [index, move] of replay.moves.entries()) {
    const technique = selectTechnique(before, move, profile);
    const step = transition(before, move, orientation(replay.playback[index + 1], frame), technique);
    if (withTrace) transitions.push(step);
    if (technique) modeledActions++;
    else unknownTechniques.add(move);
    for (const { key } of EVENT_OBJECTIVES) {
      const observation = step.observations[key];
      if (observation.value === null) continue;
      coverage[key]++;
      totals[key] += observation.value;
    }
    before = step.after;
  }

  const actionCount = replay.moves.length;
  const observations = Object.fromEntries(EVENT_OBJECTIVES.map(({ key }) =>
    [key, coverage[key] === actionCount ? modeled(totals[key]) : UNKNOWN])) as ExecutionObservationsV1;
  const summary: ExperimentalSummaryV1 = {
    profile, comparisonIdentity: executionComparisonIdentityV1(profile, frame, initial.physicalOrientation),
    actionCount, modeledActions, observations, coverage, unknownTechniques: [...unknownTechniques],
  };
  return withTrace ? { ...summary, trace: { version: EXECUTION_MODEL_V1, initial, transitions } } : summary;
}
