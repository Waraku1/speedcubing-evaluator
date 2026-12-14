import { CUBE_FACES, isRotationMove, type CubeFace, type ExecutionMove } from "../../cube/executionNotation";
import type { Hand, SolvingFrameV1 } from "../contracts";
import { retainTechniqueBeam } from "../technique-beam";
import { BEAM_WIDTH_V2, DIGITS, type Digit, type ObservationV2 } from "../v2/contracts";
import { assumed, geometric, UNKNOWN, type EvidenceKind } from "../v2/evidence";
import { techniques21 } from "./catalog";
import { capabilitiesFor, checkGrip21 } from "./grip";
import { sourced, type Claim21 } from "./evidence";
import {
  V21_OBJECTIVES, identity21, isProfile21, type Analysis21, type Channel21, type Event21, type Finger21,
  type Observations21, type Primitive21, type Profile21, type State21, type Step21, type Summary21, type Technique21,
} from "./contracts";

type Replay = Readonly<{ moves: readonly ExecutionMove[]; playback: readonly string[] }>;
const CENTERS = [4, 13, 22, 31, 40, 49];
const UNKNOWN_DIGIT: Finger21 = { roles: UNKNOWN, contact: UNKNOWN, availability: UNKNOWN, support: UNKNOWN };
const ENTRY: Primitive21 = {
  kind: "REPOSITION", hand: UNKNOWN, digits: UNKNOWN, supportDigits: UNKNOWN, contact: UNKNOWN,
  detail: assumed("Establish the declared compatible hold or wrist phase. Carried support reservations are preserved."),
};

export function centerColors(state: string, frame: SolvingFrameV1): CubeFace[] {
  return CENTERS.map(index => {
    const face = CUBE_FACES.find(candidate => candidate === state[index]);
    if (!face) throw new Error("Invalid verified playback centers.");
    return frame.colors[face];
  });
}

export function initialState(replay: Replay, frame: SolvingFrameV1, profile: Profile21): State21 {
  const fingers = Object.fromEntries(DIGITS.map(digit => [digit, UNKNOWN_DIGIT])) as Record<Digit, Finger21>;
  if (profile.start === "front-thumbs") {
    for (const digit of ["L_THUMB", "R_THUMB"] as const) fingers[digit] = { ...UNKNOWN_DIGIT, contact: sourced("F", "ollStart") };
  }
  const hold = profile.start === "unknown-grip" ? UNKNOWN : assumed("neutral" as const);
  return { frame, physicalCenters: centerColors(replay.playback[0], frame), hold,
    capabilities: capabilitiesFor(hold.value), fingers, hands: { left: UNKNOWN, right: UNKNOWN },
    wrist: { left: UNKNOWN, right: UNKNOWN }, previousTechnique: null, previousMechanism: null };
}

function channels(read: (key: Channel21) => ObservationV2): Observations21 {
  return {
    driveEvents: read("driveEvents"), gripChanges: read("gripChanges"), rotationMagnitude: read("rotationMagnitude"),
    preparationEvents: read("preparationEvents"), fingerEngagements: read("fingerEngagements"),
    wristEvents: read("wristEvents"), handEvents: read("handEvents"), contactChanges: read("contactChanges"),
  };
}
const known = (value: number, ...evidence: EvidenceKind[]): ObservationV2 =>
  ({ value, evidence: evidence.length ? evidence : ["MODEL_ASSUMPTION"], knownActions: 1 });
const unknown = (...notes: EvidenceKind[]): ObservationV2 => ({ value: null, evidence: ["UNKNOWN", ...notes], knownActions: 0 });
const zero = () => channels(() => ({ value: 0, evidence: [], knownActions: 0 }));
const eventTotals = (overrides: Partial<Observations21> = {}): Observations21 =>
  ({ ...channels(key => key === "rotationMagnitude" ? known(0, "DERIVED_GEOMETRY") : known(0)), ...overrides });

function add(a: Observations21, b: Observations21): Observations21 {
  return channels(key => {
    const x = a[key], y = b[key];
    return { value: x.value === null || y.value === null ? null : x.value + y.value,
      knownActions: x.knownActions + y.knownActions, evidence: [...new Set([...x.evidence, ...y.evidence])] };
  });
}
function actionTotals(values: Observations21): Observations21 {
  return channels(key => ({ ...values[key], knownActions: Number(values[key].value !== null) }));
}

function contactChange(fingers: State21["fingers"], digits: readonly Digit[], region: Finger21["contact"]) {
  if (region.value === null || digits.some(digit => fingers[digit].contact.value === null)) return unknown();
  return known(digits.filter(digit => fingers[digit].contact.value !== region.value).length, region.evidence);
}

function invalidate(fingers: Record<Digit, Finger21>) {
  const changed: Digit[] = [];
  for (const digit of DIGITS) {
    const original = fingers[digit];
    if (original.contact.value === null || original.contact.value === "NONE") continue;
    fingers[digit] = { ...original, contact: UNKNOWN };
    changed.push(digit);
  }
  return changed;
}

function recordActing(hands: State21["hands"], hand: Hand): State21["hands"] {
  return { ...hands, [hand]: assumed([...new Set([...(hands[hand].value ?? []), "acting" as const])]) };
}

export function runTechnique(before: State21, token: ExecutionMove, colors: readonly CubeFace[], technique: Technique21,
  detailed: boolean): Step21 | null {
  const check = checkGrip21(before, technique);
  if (check.result === "CONFLICT" && check.entry === null) return null;
  const specs = check.entry ? [ENTRY, ...technique.primitives] : technique.primitives;
  const lastDrive = specs.findLastIndex(spec => spec.kind === "DRIVE");
  let current = before;
  let totals = zero();
  const events: Event21[] = [];
  let contactEvent = false;

  for (const [index, spec] of specs.entries()) {
    const fingers = { ...current.fingers };
    let { hands, hold, wrist, capabilities, previousMechanism, physicalCenters } = current;
    let observations = eventTotals();
    let invalidatedContacts: readonly Digit[] = [];
    let supportDigits = spec.supportDigits;
    const digits = spec.digits.value ?? [];

    if (spec === ENTRY && check.entry) {
      observations = eventTotals({
        gripChanges: hold.value === null ? unknown() : known(Number(hold.value !== check.entry)),
        preparationEvents: known(1),
      });
      if (hold.value !== check.entry) {
        hands = { left: UNKNOWN, right: UNKNOWN };
        wrist = { left: UNKNOWN, right: UNKNOWN };
      }
      hold = assumed(check.entry);
      capabilities = capabilitiesFor(check.entry);
      // The documented R/U hold (and modeled mirrored L/U hold) gives
      // the acting-side index a specific top-drive capability. It does
      // not establish contact or release any reserved support digit.
      const topIndex = check.entry === "right-side" ? "R_INDEX" : check.entry === "left-side" ? "L_INDEX" : null;
      if (topIndex && fingers[topIndex].availability.value === null) {
        fingers[topIndex] = { ...fingers[topIndex], availability: assumed("available") };
      }
      if (technique.requiredWrist) {
        wrist = { ...wrist, [technique.requiredWrist.hand]: technique.requiredWrist.phase };
      }
    } else if (spec.kind === "REPOSITION") {
      observations = eventTotals({ preparationEvents: known(1, spec.detail.evidence) });
      if (technique.requiredWrist) wrist = { ...wrist, [technique.requiredWrist.hand]: technique.requiredWrist.phase };
    } else if (spec.kind === "CONTACT" || spec.kind === "STABILIZE") {
      contactEvent ||= spec.contact.value !== null;
      observations = eventTotals({ contactChanges: spec.contact.value === null ? known(0) : contactChange(fingers, digits, spec.contact) });
      for (const digit of digits) {
        const finger = fingers[digit];
        const supports = spec.kind === "STABILIZE" && spec.supportsCube !== false;
        fingers[digit] = {
          roles: supports ? assumed([...new Set([...(finger.roles.value ?? []), "support" as const])]) : finger.roles,
          support: supports ? sourced("cube", ...technique.claims) : finger.support,
          contact: spec.contact.value === null ? finger.contact : spec.contact,
          availability: spec.blocksDrive ? assumed("blocked") : finger.availability,
        };
      }
    } else if (spec.kind === "RELEASE") {
      contactEvent = true;
      observations = eventTotals({ contactChanges: contactChange(fingers, digits, spec.contact) });
      for (const digit of digits) fingers[digit] = {
        contact: spec.contact, roles: assumed([]), support: sourced("none", ...technique.claims),
        availability: sourced("available", ...technique.claims),
      };
      if (!digits.length && (spec.hand.value === "left" || spec.hand.value === "right")) {
        // A source describes departure of the hand without digit-level release details.
        const side = spec.hand.value;
        for (const digit of DIGITS.filter(d => d[0] === (side === "left" ? "L" : "R"))) fingers[digit] = UNKNOWN_DIGIT;
        hold = UNKNOWN;
        capabilities = [];
        hands = { ...hands, [side]: UNKNOWN };
        wrist = { ...wrist, [side]: UNKNOWN };
        observations = { ...observations, gripChanges: unknown() };
      }
    } else if (spec.kind === "DRIVE") {
      if (digits.some(digit => fingers[digit].availability.value === "blocked")) return null;
      const mechanism = spec.mechanism?.value ?? "UNKNOWN";
      previousMechanism = mechanism;
      for (const digit of digits) fingers[digit] = {
        ...fingers[digit], roles: assumed([...new Set([...(fingers[digit].roles.value ?? []), "drive" as const])]),
      };
      const supporting = DIGITS.filter(digit => fingers[digit].support.value === "cube");
      if (supporting.length) supportDigits = assumed(supporting);
      if (technique.supportingHand?.value) {
        const hand = technique.supportingHand.value;
        hands = { ...hands, [hand]: technique.supportingHand.evidence === "SOURCE_DESCRIBED"
          ? sourced(["supporting"] as const, ...technique.claims) : assumed(["supporting"] as const) };
      }
      if (spec.hand.value === "both") hands = recordActing(recordActing(hands, "left"), "right");
      else if (spec.hand.value !== null) hands = recordActing(hands, spec.hand.value);
      invalidatedContacts = invalidate(fingers);
      observations = eventTotals({
        driveEvents: known(1, spec.detail.evidence, "MODEL_ASSUMPTION"),
        fingerEngagements: mechanism === "FINGER_DRIVE" && spec.digits.value !== null ? known(digits.length, spec.digits.evidence) : unknown(),
        wristEvents: mechanism === "UNKNOWN" || mechanism === "COMBINED_DRIVE" ? unknown() : known(Number(mechanism === "WRIST_DRIVE"), spec.mechanism?.evidence ?? "MODEL_ASSUMPTION"),
        handEvents: mechanism === "UNKNOWN" || mechanism === "COMBINED_DRIVE" ? unknown() : known(Number(mechanism === "HAND_DRIVE"), spec.mechanism?.evidence ?? "MODEL_ASSUMPTION"),
        contactChanges: invalidatedContacts.length ? unknown() : known(0),
      });
      if (index !== lastDrive && technique.requiredWrist) {
        wrist = { ...wrist, [technique.requiredWrist.hand]: UNKNOWN };
      }
      if (index === lastDrive) {
        physicalCenters = colors;
        if (technique.resultingWrist) wrist = { ...wrist, [technique.resultingWrist.hand]: technique.resultingWrist.phase };
      }
    }
    const after = { ...current, fingers, hands, hold, capabilities, wrist, previousMechanism,
      physicalCenters, previousTechnique: technique.id };
    if (detailed) events.push({ ...spec, supportDigits, parentToken: token, techniqueId: technique.id,
      before: current, after, observations, invalidatedContacts });
    current = after;
    totals = add(totals, observations);
  }

  if (!contactEvent) totals = { ...totals, contactChanges: unknown() };
  if (technique.unspecifiedPreparation) totals = { ...totals, preparationEvents: unknown("SOURCE_DESCRIBED") };
  return { token, technique, compatibility: check.result, compatibilityReason: check.reason, before, after: current,
    observations: actionTotals(totals), events };
}

function unsupported(before: State21, token: ExecutionMove, colors: readonly CubeFace[], detailed: boolean,
  compatibility: Step21["compatibility"]): Step21 {
  const fingers = Object.fromEntries(DIGITS.map(digit => [digit, {
    ...UNKNOWN_DIGIT, availability: before.fingers[digit].availability.value === "blocked" ? before.fingers[digit].availability : UNKNOWN,
  }])) as Record<Digit, Finger21>;
  const after: State21 = { ...before, physicalCenters: colors, hold: UNKNOWN, capabilities: [], previousTechnique: null,
    previousMechanism: "UNKNOWN", hands: { left: UNKNOWN, right: UNKNOWN }, wrist: { left: UNKNOWN, right: UNKNOWN }, fingers };
  const rotation = isRotationMove(token);
  const observations = channels(key => key === "rotationMagnitude" ? known(rotation ? (token.endsWith("2") ? 2 : 1) : 0,
    "DERIVED_GEOMETRY") : unknown());
  const events: Event21[] = rotation && detailed ? [{
    kind: "REORIENT", digits: UNKNOWN, hand: UNKNOWN, supportDigits: UNKNOWN, contact: UNKNOWN,
    detail: geometric("Verified geometric reorientation. Hand execution is unknown."), turnUnits: token.endsWith("2") ? 2 : 1,
    parentToken: token, techniqueId: null, before, after, observations,
  }] : [];
  return { token, technique: null, compatibility, compatibilityReason: compatibility === "CONFLICT" ?
    "No available technique meets the carried support constraints." : "No applicable instructional hand technique.",
    before, after, events, observations };
}

type Path = {
  state: State21; totals: Observations21; id: string; steps: Step21[]; claims: Set<Claim21>;
  unsupported: Set<ExecutionMove>; modeled: number; compatible: number; preferred: number; wristSegmentation: string;
};
function dominates(a: Path, b: Path) {
  return V21_OBJECTIVES.every(({ key }) => a.totals[key].value !== null && b.totals[key].value !== null &&
    a.totals[key].value! <= b.totals[key].value!) &&
    V21_OBJECTIVES.some(({ key }) => a.totals[key].value! < b.totals[key].value!);
}

function retain(paths: Path[]) {
  const dominated = new Set(paths.filter(path => paths.some(other => dominates(other, path))));
  paths.sort((a, b) => {
    for (const { key } of V21_OBJECTIVES) {
      const comparison = b.totals[key].knownActions - a.totals[key].knownActions;
      if (comparison) return comparison;
    }
    const front = Number(dominated.has(a)) - Number(dominated.has(b));
    if (front) return front;
    if (V21_OBJECTIVES.every(({ key }) => a.totals[key].value !== null && b.totals[key].value !== null)) {
      for (const { key } of V21_OBJECTIVES) {
        const comparison = a.totals[key].value! - b.totals[key].value!;
        if (comparison) return comparison;
      }
    }
    return b.compatible - a.compatible || b.preferred - a.preferred || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  });
  const primary = paths[0];
  const alternative = paths.find(path => path.wristSegmentation !== primary.wristSegmentation) ??
    paths.find(path => V21_OBJECTIVES.some(({ key }) => path.totals[key].value !== primary.totals[key].value));
  return retainTechniqueBeam(paths, alternative, BEAM_WIDTH_V2, path => path.state.previousTechnique, path =>
    JSON.stringify(path.state));
}

export function analyzeExecution21(replay: Replay, frame: SolvingFrameV1, profile: Profile21, detailed: true): Analysis21;
export function analyzeExecution21(replay: Replay, frame: SolvingFrameV1, profile: Profile21): Summary21;
export function analyzeExecution21(replay: Replay, frame: SolvingFrameV1, profile: Profile21, detailed = false) {
  if (!isProfile21(profile) || replay.playback.length !== replay.moves.length + 1) {
    throw new Error("Expected a v2.1 profile and verified physical playback.");
  }
  const initial = initialState(replay, frame, profile);
  const notation = replay.moves.join(" ");
  let beam: Path[] = [{ state: initial, totals: zero(), id: "", steps: [], preferred: 0, modeled: 0, compatible: 0,
    claims: new Set(profile.start === "front-thumbs" ? ["ollStart"] : []), unsupported: new Set(), wristSegmentation: "" }];
  for (const [index, token] of replay.moves.entries()) {
    const colors = centerColors(replay.playback[index + 1], frame);
    beam = retain(beam.flatMap(path => {
      const catalog = techniques21(token, notation, index, path.state.previousTechnique);
      const options = catalog.flatMap(technique => runTechnique(path.state, token, colors, technique, detailed) ?? []);
      if (!options.length) options.push(unsupported(path.state, token, colors, detailed, catalog.length ? "CONFLICT" : "UNKNOWN"));
      return options.map(step => {
        const technique = step.technique;
        const id = technique?.id ?? `unknown-${token}`;
        return {
          state: step.after, totals: add(path.totals, step.observations), id: path.id ? `${path.id}/${id}` : id,
          steps: detailed ? [...path.steps, step] : path.steps,
          claims: detailed && technique ? new Set([...path.claims, ...technique.claims]) : path.claims,
          unsupported: technique ? path.unsupported : new Set([...path.unsupported, token]),
          modeled: path.modeled + Number(technique !== null),
          compatible: path.compatible + Number(step.compatibility === "COMPATIBLE"),
          preferred: path.preferred + Number(technique?.hand.value === profile.handPreference),
          wristSegmentation: technique?.requiredWrist && token.endsWith("2")
            ? path.wristSegmentation + (id.endsWith("two-drives") ? "2" : "1") : path.wristSegmentation,
        };
      });
    }));
  }
  const primary = beam[0];
  const summary: Summary21 = {
    profile, comparisonIdentity: JSON.stringify([identity21(profile), frame.down, frame.front, initial.physicalCenters]),
    primaryId: primary.id, observations: primary.totals, modeledActions: primary.modeled, actionCount: replay.moves.length,
    unknownTechniques: [...primary.unsupported],
  };
  return detailed ? { ...summary, traces: beam.map(path => ({ id: path.id, initial, steps: path.steps,
    observations: path.totals, claims: [...path.claims] })) } : summary;
}
