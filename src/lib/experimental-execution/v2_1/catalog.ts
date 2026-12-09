import type { ExecutionMove } from "../../cube/executionNotation";
import type { Hand } from "../contracts";
import { TECHNIQUES_V2 } from "../v2/catalog";
import type { Digit } from "../v2/contracts";
import { assumed, UNKNOWN } from "../v2/evidence";
import type { Capability, Contact21, Mechanism, Primitive21, Technique21, WristPhase } from "./contracts";
import { A_PERM_CONTEXT, sourced, type Claim21, type Fact21 } from "./evidence";

const inherited: Technique21[] = TECHNIQUES_V2.flatMap(technique => {
  if (!technique.token.value || !technique.grip.value) return [];
  return [{
    id: technique.id, token: technique.token.value, capability: technique.grip.value === "neutral" ? "top" : technique.grip.value,
    claims: technique.claims, hand: technique.hand, assumption: technique.assumption,
    unspecifiedPreparation: Boolean(technique.unspecifiedPreparation),
    primitives: technique.primitives.map(primitive => ({
      ...primitive, supportDigits: primitive.kind === "STABILIZE" && primitive.supportsCube !== false ? primitive.digits : UNKNOWN,
      ...(primitive.kind === "DRIVE" ? { mechanism: assumed<Mechanism>(
        technique.id === "u-right-hand-push" ? "HAND_DRIVE" : "FINGER_DRIVE") } : {}),
    })),
  }];
});

function contact(digit: Digit, hand: Hand, region: Fact21<Contact21>): Primitive21 {
  const described = region.evidence === "SOURCE_DESCRIBED";
  return { kind: "CONTACT", digits: described ? sourced([digit], "ruwixRight") : assumed([digit]),
    hand: described ? sourced(hand, "ruwixRight") : assumed(hand), supportDigits: UNKNOWN,
    contact: region, detail: assumed("Establish the technique’s documented or mirrored starting contact.") };
}

function wrist(side: Hand, token: ExecutionMove, id: string, direction: "CW" | "CCW", separated = false): Technique21 {
  const left = side === "left";
  const thumb: Digit = left ? "L_THUMB" : "R_THUMB";
  const fingers: Digit[] = left ? ["L_INDEX", "L_MIDDLE", "L_RING"] : ["R_INDEX", "R_MIDDLE", "R_RING"];
  const primePlacement = left ? direction === "CW" : direction === "CCW";
  const thumbRegion = primePlacement ? "F" : left ? "L-bottom-edge" : "R-bottom-edge";
  const fingerRegion = primePlacement ? "B" : left ? "L-top-pieces" : "R-top-pieces";
  const placement = (region: Contact21) => left ? assumed(region) : sourced(region, "ruwixRight");
  const phase: WristPhase = direction === "CW" ? "positive-ready" : "negative-ready";
  const half = token.endsWith("2");
  const supportingHand = left ? assumed<Hand>("right") : sourced<Hand>("left", "ruwixRight");
  const hand = left ? assumed(side) : sourced(side, "ruwixRight");
  const drive: Primitive21 = {
    kind: "DRIVE", mechanism: sourced("WRIST_DRIVE", "wikiWrist", left ? "ruwixLeft" : "ruwixRight"),
    hand, digits: UNKNOWN, supportDigits: UNKNOWN, contact: UNKNOWN, turnUnits: half && !separated ? 2 : 1,
    direction: half || left ? assumed(direction) : sourced(direction, "ruwixRight"),
    detail: half ? assumed(separated ? "One quarter of a modeled two-drive half turn." : "Modeled continuous 180-degree wrist drive.")
      : sourced("Drive the side layer through the wrist.", "wikiWrist"),
  };
  const contacts = [contact(thumb, side, placement(thumbRegion)), ...fingers.map(digit => contact(digit, side, placement(fingerRegion)))];
  const reset: Primitive21 = { kind: "REPOSITION", hand, digits: UNKNOWN, supportDigits: UNKNOWN, contact: UNKNOWN,
    detail: assumed("Explicit wrist reset within the same hold before the second quarter drive.") };
  return {
    id, token, capability: left ? "left-wrist" : "right-wrist", claims: [left ? "ruwixLeft" : "ruwixRight", "wikiWrist", "cvHold"],
    hand, supportingHand, requiredWrist: { hand: side, phase: assumed(phase) },
    resultingWrist: { hand: side, phase: half ? UNKNOWN : assumed(phase === "positive-ready" ? "negative-ready" : "positive-ready") },
    primitives: separated ? [...contacts, drive, reset, ...contacts, drive] : [...contacts, drive],
    assumption: left ? "Mirroring is instructed; reflected contacts and phase mapping are modeled. Post-turn contacts are unknown."
      : "The source describes entry contacts. Digit roles in wrist torque, exit contacts and half-turn timing are unspecified. A quarter-turn endpoint phase is modeled.",
  };
}

function finger(id: string, token: ExecutionMove, capability: Capability, hand: Hand, digit: Digit, claim: Claim21,
  detail: string, context?: Technique21["context"]): Technique21 {
  return { id, token, capability, hand: sourced(hand, claim), claims: [claim],
    primitives: [{ kind: "DRIVE", mechanism: sourced("FINGER_DRIVE", claim), hand: sourced(hand, claim),
      digits: sourced([digit], claim), supportDigits: UNKNOWN, contact: UNKNOWN, detail: sourced(detail, claim), turnUnits: 1 }],
    context, assumption: "Entry hold is modeled. The described digit does not establish a contact trajectory or final grip." };
}

export const TECHNIQUES_21: readonly Technique21[] = [
  ...inherited,
  wrist("right", "R", "r-wrist", "CW"), wrist("right", "R'", "rp-wrist", "CCW"),
  wrist("left", "L", "l-wrist", "CW"), wrist("left", "L'", "lp-wrist", "CCW"),
  ...(["CW", "CCW"] as const).flatMap(direction => (["right", "left"] as const).flatMap(side => {
    const face = side === "right" ? "R" : "L";
    const prefix = `${face.toLowerCase()}2-${direction.toLowerCase()}`;
    return [wrist(side, `${face}2`, `${prefix}-wrist`, direction),
      wrist(side, `${face}2`, `${prefix}-two-drives`, direction, true)];
  })),
  finger("u-ruwix-right", "U", "top", "right", "R_INDEX", "ruwixTop", "Right index pushes the top layer."),
  finger("up-ruwix-left", "U'", "top", "left", "L_INDEX", "ruwixTop", "Left index pushes the top layer."),
  finger("b-prime-tloh-a-perm", "B'", "back", "right", "R_RING", "wikiTloh", "Annotated right-ring push.",
    { notation: A_PERM_CONTEXT, index: 1, previous: ["rp-wrist"] }),
  finger("b-tloh-a-perm", "B", "back", "left", "L_INDEX", "wikiTloh", "Annotated left-index B.",
    { notation: A_PERM_CONTEXT, index: 11, previous: ["r2-ccw-wrist"] }),
];

const catalog = new Map<ExecutionMove, Technique21[]>();
for (const entry of TECHNIQUES_21) {
  const units = entry.primitives.reduce((sum, primitive) => sum + (primitive.turnUnits ?? 0), 0);
  if (units !== (entry.token.endsWith("2") ? 2 : 1)) throw new Error(`Invalid v2.1 primitive geometry: ${entry.id}`);
  const list = catalog.get(entry.token) ?? [];
  list.push(entry);
  catalog.set(entry.token, list);
}

export function techniques21(token: ExecutionMove, notation = "", index = 0, previous: string | null = null) {
  return (catalog.get(token) ?? []).filter(technique => !technique.context ||
    (technique.context.notation === notation && technique.context.index === index &&
      (!technique.context.previous || (previous !== null && technique.context.previous.includes(previous)))));
}
