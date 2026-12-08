import { CUBE_FACES, isRotationMove, type CubeFace, type ExecutionMove } from "../../cube/executionNotation";
import type { SolvingFrameV1 } from "../contracts";
import { techniquesForV2 } from "./catalog";
import {
  BEAM_WIDTH_V2, DIGITS, MODEL_V2, V2_OBJECTIVES, isProfileV2, profileIdentityV2,
  type AnalysisV2, type ChannelV2, type Digit, type FingerStateV2, type HumanStateV2, type ObservationV2,
  type ObservationsV2, type PrimitiveEventV2, type PrimitiveSpec, type ProfileV2, type Role,
  type SummaryV2, type TechniqueV2, type TokenTraceV2,
} from "./contracts";
import { assumed, described, geometric, UNKNOWN, type ClaimId, type EvidenceKind } from "./evidence";

type Replay = Readonly<{ moves: readonly ExecutionMove[]; playback: readonly string[] }>;
const CENTERS = [4, 13, 22, 31, 40, 49];
const UNKNOWN_DIGIT: FingerStateV2 = { roles: UNKNOWN, contact: UNKNOWN, support: UNKNOWN, availability: UNKNOWN };
const CLEAR: PrimitiveSpec = { kind: "REPOSITION", digits: UNKNOWN, hand: UNKNOWN, contact: UNKNOWN,
  detail: assumed("Enter the abstract grip for the next technique; release modeled blocked supports.") };

function fingerMap(): Record<Digit, FingerStateV2> {
  return Object.fromEntries(DIGITS.map(digit => [digit, UNKNOWN_DIGIT])) as Record<Digit, FingerStateV2>;
}

function orientation(facelets: string, frame: SolvingFrameV1): CubeFace[] {
  return CENTERS.map(index => {
    const face = CUBE_FACES.find(symbol => symbol === facelets[index]);
    if (!face) throw new Error("Invalid verified playback centers.");
    return frame.colors[face];
  });
}

function initialState(replay: Replay, frame: SolvingFrameV1, profile: ProfileV2): HumanStateV2 {
  const fingers = fingerMap();
  if (profile.start === "front-thumbs") {
    for (const digit of ["L_THUMB", "R_THUMB"] as const) {
      fingers[digit] = { ...UNKNOWN_DIGIT, contact: described("F", "ollStart") };
    }
  }
  return { model: MODEL_V2, frame, physicalCenters: orientation(replay.playback[0], frame), fingers,
    grip: profile.start === "unknown-grip" ? UNKNOWN : assumed("neutral"),
    previousTechnique: null, preparation: UNKNOWN };
}

const known = (value: number, evidence: EvidenceKind = "MODEL_ASSUMPTION"): ObservationV2 =>
  ({ value, evidence: [evidence], knownActions: 1 });
const unknown = (): ObservationV2 => ({ value: null, evidence: ["UNKNOWN"], knownActions: 0 });

function eventObservations(overrides: Partial<ObservationsV2> = {}): ObservationsV2 {
  return { driveEngagements: known(0), gripChanges: known(0), rotationMagnitude: known(0, "DERIVED_GEOMETRY"),
    preparationEvents: known(0), contactChanges: known(0), ...overrides };
}

function forChannels(read: (key: ChannelV2) => ObservationV2): ObservationsV2 {
  return {
    driveEngagements: read("driveEngagements"), gripChanges: read("gripChanges"),
    rotationMagnitude: read("rotationMagnitude"), preparationEvents: read("preparationEvents"),
    contactChanges: read("contactChanges"),
  };
}

function addObservations(a: ObservationsV2, b: ObservationsV2): ObservationsV2 {
  return forChannels(key => {
    const x = a[key], y = b[key];
    return {
      value: x.value === null || y.value === null ? null : x.value + y.value,
      knownActions: x.knownActions + y.knownActions,
      evidence: [...new Set([...x.evidence, ...y.evidence])],
    };
  });
}

function actionTotals(observations: ObservationsV2): ObservationsV2 {
  return forChannels(key => ({ ...observations[key], knownActions: Number(observations[key].value !== null) }));
}

function zero(): ObservationsV2 {
  return forChannels(() => ({ value: 0, evidence: [], knownActions: 0 }));
}

function withRole(finger: FingerStateV2, role: Role, spec: PrimitiveSpec): FingerStateV2 {
  const roles = [...new Set([...(finger.roles.value ?? []), role])];
  return { ...finger, roles: spec.digits.evidence === "SOURCE_DESCRIBED" && !finger.roles.value
    ? described(roles, ...(spec.digits.claims ?? [])) : assumed(roles) };
}

function runTechnique(before: HumanStateV2, token: ExecutionMove, centers: readonly CubeFace[],
  technique: TechniqueV2, detailed: boolean): TokenTraceV2 | null {
  const reposition = before.grip.value !== technique.grip.value;
  const events: PrimitiveEventV2[] = [];
  const specs = reposition ? [CLEAR, ...technique.primitives] : technique.primitives;
  const lastDrive = specs.findLastIndex(spec => spec.kind === "DRIVE");
  let current: HumanStateV2 = before;
  let totals = zero();
  let hasContactEvent = false;

  for (const [index, spec] of specs.entries()) {
    let fingers = { ...current.fingers };
    let grip = current.grip;
    let preparation = index === 0 ? assumed("no-modeled-entry" as const) : current.preparation;
    const digits = spec.digits.value ?? [];
    let observations = eventObservations();

    if (spec === CLEAR) {
      const knownGrip = grip.value !== null;
      grip = technique.grip;
      preparation = assumed("repositioned");
      const released = DIGITS.filter(digit => fingers[digit].availability.value === "blocked");
      for (const digit of released) fingers[digit] = {
        roles: assumed([]), contact: assumed("NONE"), availability: assumed("available"), support: assumed("none"),
      };
      hasContactEvent ||= released.length > 0;
      observations = eventObservations({
        gripChanges: knownGrip ? known(1) : unknown(),
        contactChanges: released.some(digit => current.fingers[digit].contact.value === null) ? unknown() :
          known(released.filter(digit => current.fingers[digit].contact.value !== "NONE").length),
        preparationEvents: known(1),
      });
    } else if (spec.kind === "REPOSITION") {
      preparation = assumed("repositioned");
      observations = eventObservations({ preparationEvents: known(1, spec.detail.evidence) });
    } else if (spec.kind === "DRIVE") {
      if (digits.some(digit => fingers[digit].availability.value === "blocked")) return null;
      for (const digit of digits) fingers[digit] = withRole(fingers[digit], "drive", spec);
      const evidence = new Set([spec.digits.evidence, spec.detail.evidence]);
      if (technique.id === "u2-index-continuation" || technique.id === "u-right-hand-push") evidence.add("MODEL_ASSUMPTION");
      observations = eventObservations({ driveEngagements: { value: digits.length, evidence: [...evidence], knownActions: 1 } });
    } else if (spec.kind === "CONTACT" || spec.kind === "STABILIZE") {
      if (spec.contact.value !== null) {
        if (digits.some(digit => fingers[digit].availability.value === "blocked" &&
          fingers[digit].contact.value !== null && fingers[digit].contact.value !== spec.contact.value)) return null;
        hasContactEvent = true;
        observations = eventObservations({
          contactChanges: digits.some(digit => fingers[digit].contact.value === null) ? unknown() :
            known(digits.filter(digit => fingers[digit].contact.value !== spec.contact.value).length, spec.contact.evidence),
        });
      }
      for (const digit of digits) {
        let finger = fingers[digit];
        if (spec.kind === "STABILIZE" && spec.supportsCube !== false) {
          finger = { ...withRole(finger, "support", spec), support: described("cube", ...(technique.claims)) };
        }
        fingers[digit] = {
          ...finger, contact: spec.contact.value === null ? finger.contact : spec.contact,
          availability: spec.blocksDrive ? assumed("blocked") : finger.availability,
        };
      }
    } else if (spec.kind === "RELEASE" && spec.digits.value !== null && spec.contact.value === "NONE") {
      hasContactEvent = true;
      observations = eventObservations({ contactChanges: digits.some(digit => fingers[digit].contact.value === null)
        ? unknown() : known(digits.filter(digit => fingers[digit].contact.value !== "NONE").length, spec.contact.evidence) });
      for (const digit of digits) fingers[digit] = {
        roles: assumed([]), contact: spec.contact, availability: described("available", ...(technique.claims)),
        support: described("none", ...(technique.claims)),
      };
    } else if (spec.kind === "RELEASE") {
      // The text names a departing hand. Digit-level changes remain unknown.
      const hand = spec.hand.value;
      fingers = Object.fromEntries(DIGITS.map(digit => [digit,
        (hand === "right" && digit.startsWith("R_")) || (hand === "left" && digit.startsWith("L_"))
          ? UNKNOWN_DIGIT : fingers[digit],
      ])) as Record<Digit, FingerStateV2>;
      hasContactEvent = true;
      observations = eventObservations({ contactChanges: unknown(), gripChanges: unknown() });
      grip = UNKNOWN;
    }

    const after: HumanStateV2 = { ...current, grip, preparation, fingers, previousTechnique: technique.id,
      physicalCenters: index === lastDrive ? centers : current.physicalCenters };
    if (detailed) events.push({ ...spec, parentToken: token, techniqueId: technique.id, before: current, after, observations });
    current = after;
    totals = addObservations(totals, observations);
  }

  if (!hasContactEvent) totals = { ...totals, contactChanges: unknown() };
  if (technique.unspecifiedPreparation) totals = {
    ...totals, preparationEvents: { value: null, knownActions: 0, evidence: ["SOURCE_DESCRIBED", "UNKNOWN"] },
  };
  return { token, technique, events, before, after: current, observations: actionTotals(totals) };
}

function unsupported(before: HumanStateV2, token: ExecutionMove, centers: readonly CubeFace[], detailed: boolean): TokenTraceV2 {
  const after: HumanStateV2 = { ...before, physicalCenters: centers, fingers: fingerMap(), grip: UNKNOWN,
    preparation: UNKNOWN, previousTechnique: null };
  const observations = eventObservations({
    driveEngagements: unknown(), gripChanges: unknown(), preparationEvents: unknown(), contactChanges: unknown(),
    rotationMagnitude: known(isRotationMove(token) ? (token.endsWith("2") ? 2 : 1) : 0, "DERIVED_GEOMETRY"),
  });
  const events: PrimitiveEventV2[] = detailed && isRotationMove(token) ? [{
    kind: "REORIENT", parentToken: token, techniqueId: null, before, after, observations, digits: UNKNOWN,
    hand: UNKNOWN, contact: UNKNOWN, detail: geometric("Physical whole-cube rotation from verified playback"),
    turnUnits: token.endsWith("2") ? 2 : 1,
  }] : [];
  return { token, technique: null, events, before, after, observations };
}

type Path = {
  state: HumanStateV2; observations: ObservationsV2; id: string; steps: TokenTraceV2[];
  claims: Set<ClaimId>; unsupported: Set<ExecutionMove>; modeled: number; preferenceMatches: number; continuations: number;
};

function dominates(a: Path, b: Path) {
  let strict = false;
  for (const { key } of V2_OBJECTIVES) {
    const left = a.observations[key].value, right = b.observations[key].value;
    if (left === null || right === null || left > right) return false;
    if (left < right) strict = true;
  }
  return strict;
}

function stateKey(state: HumanStateV2) {
  return JSON.stringify([state.grip, state.preparation, state.physicalCenters, state.previousTechnique,
    DIGITS.map(digit => state.fingers[digit])]);
}

function retain(paths: Path[]): Path[] {
  const dominated = new Set(paths.filter(path => paths.some(other => dominates(other, path))));
  paths.sort((a, b) => {
    for (const { key } of V2_OBJECTIVES) {
      const coverage = b.observations[key].knownActions - a.observations[key].knownActions;
      if (coverage) return coverage;
    }
    const front = Number(dominated.has(a)) - Number(dominated.has(b));
    if (front) return front;
    if (V2_OBJECTIVES.every(({ key }) => a.observations[key].value !== null && b.observations[key].value !== null)) {
      for (const { key } of V2_OBJECTIVES) {
        const delta = a.observations[key].value! - b.observations[key].value!;
        if (delta) return delta;
      }
    }
    return b.preferenceMatches - a.preferenceMatches || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });

  const techniques = new Set<string | null>();
  const states = new Set<string>();
  const kept = new Set<Path>();
  const vectorKey = (path: Path) => V2_OBJECTIVES.map(({ key }) =>
    [path.observations[key].value, path.observations[key].knownActions].join(":")).join("/");
  const keep = (path: Path) => {
    techniques.add(path.state.previousTechnique);
    states.add(stateKey(path.state));
    kept.add(path);
  };
  // Preserve one different objective/coverage history when feasible. An
  // incomplete history remains an alternative, never a better estimate.
  keep(paths[0]);
  const alternative = paths.find(path => path.continuations !== paths[0].continuations) ??
    paths.find(path => vectorKey(path) !== vectorKey(paths[0]));
  if (alternative) keep(alternative);
  for (const path of paths) {
    if (techniques.has(path.state.previousTechnique)) continue;
    keep(path);
    if (kept.size === BEAM_WIDTH_V2) return [...kept];
  }
  for (const path of paths) {
    const key = stateKey(path.state);
    if (states.has(key)) continue;
    states.add(key);
    kept.add(path);
    if (kept.size === BEAM_WIDTH_V2) return [...kept];
  }
  return [...new Set([...kept, ...paths])].slice(0, BEAM_WIDTH_V2);
}

export function analyzeExecutionV2(replay: Replay, frame: SolvingFrameV1, profile: ProfileV2, detailed: true): AnalysisV2;
export function analyzeExecutionV2(replay: Replay, frame: SolvingFrameV1, profile: ProfileV2): SummaryV2;
export function analyzeExecutionV2(replay: Replay, frame: SolvingFrameV1, profile: ProfileV2, detailed = false) {
  if (!isProfileV2(profile) || replay.playback.length !== replay.moves.length + 1) {
    throw new Error("Expected a v2 profile and verified physical playback.");
  }
  const initial = initialState(replay, frame, profile);
  const initialClaims = new Set<ClaimId>(profile.start === "front-thumbs" ? ["ollStart"] : []);
  let beam: Path[] = [{ state: initial, observations: zero(), id: "", steps: [], claims: initialClaims,
    unsupported: new Set(), modeled: 0, preferenceMatches: 0, continuations: 0 }];

  for (const [index, token] of replay.moves.entries()) {
    const centers = orientation(replay.playback[index + 1], frame);
    const techniques = techniquesForV2(token);
    const extended = beam.flatMap(path => {
      const options = techniques.flatMap(technique => runTechnique(path.state, token, centers, technique, detailed) ?? []);
      if (!options.length) options.push(unsupported(path.state, token, centers, detailed));
      return options.map(step => ({
        state: step.after, observations: addObservations(path.observations, step.observations),
        id: [path.id, step.technique?.id ?? `unknown-${token}`].filter(Boolean).join("/"),
        steps: detailed ? [...path.steps, step] : path.steps,
        claims: detailed && step.technique ? new Set([...path.claims, ...step.technique.claims]) : path.claims,
        unsupported: step.technique ? path.unsupported : new Set([...path.unsupported, token]),
        modeled: path.modeled + Number(step.technique !== null),
        preferenceMatches: path.preferenceMatches + Number(step.technique?.hand.value === profile.handPreference),
        continuations: path.continuations + Number(step.technique?.id === "u2-index-continuation"),
      }));
    });
    beam = retain(extended);
  }
  const primary = beam[0];
  const summary: SummaryV2 = {
    profile, comparisonIdentity: JSON.stringify([profileIdentityV2(profile), frame.down, frame.front,
      initial.physicalCenters, "drive/grip/rotation/preparation-v2", BEAM_WIDTH_V2]),
    primaryId: primary.id, observations: primary.observations, actionCount: replay.moves.length,
    modeledActions: primary.modeled, unknownTechniques: [...primary.unsupported],
  };
  return detailed ? { ...summary, traces: beam.map(path => ({
    id: path.id, initial, steps: path.steps, observations: path.observations, claims: [...path.claims],
  })) } : summary;
}
