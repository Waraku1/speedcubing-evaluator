import type { ExecutionMove } from "../../cube/executionNotation";
import type { Hand } from "../contracts";
import type { Contact, Digit, GripV2, PrimitiveKind, PrimitiveSpec, TechniqueV2 } from "./contracts";
import { assumed, described, UNKNOWN, type ClaimId, type Fact } from "./evidence";

function action(kind: PrimitiveKind, claim: ClaimId, hand: Hand | "both", digits: readonly Digit[],
  description: string, options: {
    contact?: Fact<Contact>; units?: 1 | 2; assumedHand?: boolean; blocksDrive?: boolean; supportsCube?: boolean;
  } = {}): PrimitiveSpec {
  return {
    kind, hand: options.assumedHand ? assumed(hand) : described(hand, claim),
    digits: options.assumedHand ? assumed(digits) : described(digits, claim),
    contact: options.contact ?? UNKNOWN, detail: described(description, claim), turnUnits: options.units,
    blocksDrive: options.blocksDrive, supportsCube: options.supportsCube,
  };
}

function drive(claim: ClaimId, hand: Hand | "both", digits: readonly Digit[], description: string, units: 1 | 2 = 1, assumedHand = false) {
  return action("DRIVE", claim, hand, digits, description, { units, assumedHand });
}

function contact(claim: ClaimId, hand: Hand, digit: Digit, region: Contact) {
  return action("CONTACT", claim, hand, [digit], "Place the named finger on the described face.", { contact: described(region, claim) });
}

function technique(id: string, token: ExecutionMove, grip: GripV2, claims: readonly [ClaimId, ...ClaimId[]],
  primitives: readonly PrimitiveSpec[], assumption = "Abstract entry grip and any transition beyond the described action are model choices.",
  unspecifiedPreparation?: ClaimId): TechniqueV2 {
  const driver = primitives.find(event => event.kind === "DRIVE");
  const units = primitives.reduce((sum, event) => sum + (event.turnUnits ?? 0), 0);
  if (!driver || units !== (token.endsWith("2") ? 2 : 1)) throw new Error(`Invalid technique geometry: ${id}`);
  return { id, token: described(token, ...claims), grip: assumed(grip), hand: driver.hand, primitives, claims, assumption, unspecifiedPreparation };
}

function single(id: string, token: ExecutionMove, grip: GripV2, claim: ClaimId, hand: Hand, digit: Digit, description: string) {
  return technique(id, token, grip, [claim], [drive(claim, hand, [digit], description)]);
}

function uDouble(hand: Hand) {
  const prefix = hand === "left" ? "L" : "R";
  return technique(`u2-${hand}-double`, "U2", "top", ["uDouble", "uSupport"], [
    action("STABILIZE", "uSupport", hand, [`${prefix}_RING`], "Ring supports the cube while the middle finger is lifted.", { blocksDrive: true }),
    action("RELEASE", "uSupport", hand, [`${prefix}_MIDDLE`], "Lift the middle finger for the second trigger.", { contact: described("NONE", "uSupport") }),
    drive("uDouble", hand, [`${prefix}_INDEX`], "First trigger"),
    drive("uDouble", hand, [`${prefix}_MIDDLE`], "Second trigger"),
  ]);
}

export const TECHNIQUES_V2: readonly TechniqueV2[] = [
  technique("u-right-hand-push", "U", "top", ["uPush"], [
    drive("uPush", "right", ["R_INDEX", "R_MIDDLE", "R_RING"], "Whole-hand push, modeled as a single co-drive"),
  ], "The instructional text names all three fingers. Their grouping into one simultaneous drive is modeled."),
  single("u-left-index-push", "U", "top", "uPush", "left", "L_INDEX", "Index push"),
  technique("u-left-index-pull", "U", "top", ["uPull"], [
    action("REPOSITION", "uPull", "left", ["L_INDEX"], "Bring the index toward the front before the pull."),
    drive("uPull", "left", ["L_INDEX"], "Index pull"),
  ]),
  technique("u-right-index-thumb-top", "U", "top", ["uPull"], [
    contact("uPull", "right", "R_THUMB", "U"),
    drive("uPull", "right", ["R_INDEX"], "Index pull with thumb on U"),
  ]),
  technique("u-right-ring-pull", "U", "top", ["uPull"], [
    contact("uPull", "right", "R_RING", "B"), drive("uPull", "right", ["R_RING"], "Ring pull from B"),
  ]),
  single("up-right-index-push", "U'", "top", "uPush", "right", "R_INDEX", "Index push"),
  technique("up-right-index-pull", "U'", "top", ["uPull"], [
    action("REPOSITION", "uPull", "right", ["R_INDEX"], "Mirror the described left-index preparation."),
    drive("uPull", "right", ["R_INDEX"], "Mirrored index pull"),
  ]),
  technique("up-left-index-trigger", "U'", "top", ["upLeft"], [
    { ...drive("upLeft", "left", ["L_INDEX"], "Left-hand trigger"), digits: assumed(["L_INDEX"]) },
  ], "The example specifies the left-hand trigger. Index is inferred from the basic turning description."),
  technique("up-right-thumb-push", "U'", "top", ["upThumb"], [drive("upThumb", "right", ["R_THUMB"], "Thumb push")], undefined, "upThumb"),
  uDouble("right"),
  uDouble("left"),
  technique("u2-index-continuation", "U2", "top", ["uContinue"], [
    drive("uContinue", "right", ["R_INDEX"], "Index trigger continues through a push", 2, true),
  ], "Right-hand assignment and grouping into one continuous drive are modeled.", "uContinue"),
  single("d-left-ring", "D", "bottom", "d", "left", "L_RING", "Ring trigger"),
  technique("d-right-thumb", "D", "bottom", ["d"], [
    contact("d", "right", "R_THUMB", "F"), drive("d", "right", ["R_THUMB"], "Thumb push from F"),
  ]),
  single("dp-right-ring", "D'", "bottom", "d", "right", "R_RING", "Ring trigger"),
  single("dp-left-ring-push", "D'", "bottom", "d", "left", "L_RING", "Ring push"),
  technique("d2-little-ring", "D2", "bottom", ["d2"], [
    drive("d2", "left", ["L_LITTLE"], "First trigger"), drive("d2", "left", ["L_RING"], "Second trigger"),
  ]),
  technique("d2-ring-little", "D2", "bottom", ["d2"], [
    drive("d2", "left", ["L_RING"], "First trigger"), drive("d2", "left", ["L_LITTLE"], "Second trigger"),
  ]),
  ...(["left", "right"] as const).flatMap(hand => {
    const digit = hand === "left" ? "L_RING" : "R_RING";
    return [
      single(`m-${hand}-ring-push`, "M", "slice", "m", hand, digit, "Ring push"),
      single(`m-${hand}-ring-pull`, "M", "slice", "m", hand, digit, "Ring pull"),
      technique(`mp-${hand}-ring`, "M'", "slice", ["m", "mp"], [drive("mp", hand, [digit], "Ring trigger")]),
    ];
  }),
  technique("m2-little-ring", "M2", "slice", ["m2"], [
    drive("m2", "right", ["R_LITTLE"], "Little-finger trigger", 1, true),
    drive("m2", "right", ["R_RING"], "Ring trigger", 1, true),
  ], "The catalog uses the listed digit order and assumes right hand."),
  technique("m2-ring-middle", "M2", "slice", ["m2"], [
    action("STABILIZE", "m2", "right", ["R_INDEX"], "Index holds the cube and cannot drive U on that hand.", { assumedHand: true, blocksDrive: true }),
    drive("m2", "right", ["R_RING"], "Ring trigger", 1, true), drive("m2", "right", ["R_MIDDLE"], "Middle trigger", 1, true),
  ], "Right-hand assignment and retention of reserved support until a modeled context change are assumptions."),
  technique("m2-bilateral-ring", "M2", "slice", ["m2"], [
    action("STABILIZE", "m2", "both", ["L_MIDDLE", "R_MIDDLE"], "Middle fingers are reserved; their contacts and support are unknown.", { blocksDrive: true, supportsCube: false }),
    drive("m2", "left", ["L_RING"], "First ring trigger; left-first order is modeled", 1, true),
    drive("m2", "right", ["R_RING"], "Second ring trigger", 1, true),
  ], "Bilateral ring participation is described. Left-first order and retention of the restriction until modeled reposition are assumptions."),
  technique("f-right-index", "F", "front", ["f", "fBasic"], [
    { ...drive("fBasic", "right", ["R_INDEX"], "Right-hand front trigger"), digits: assumed(["R_INDEX"]) },
  ], "The right-hand front trigger is described. The index assignment is inferred from the basic turning cues."),
  technique("f-thumb-drop", "F", "front", ["f"], [
    action("STABILIZE", "f", "right", ["R_MIDDLE"], "Middle finger supports D.", { contact: described("D", "f"), blocksDrive: true, assumedHand: true }),
    action("CONTACT", "f", "right", ["R_THUMB"], "Thumb drops from U.", { contact: described("U", "f"), assumedHand: true }),
    drive("f", "right", ["R_THUMB"], "Thumb drop", 1, true),
  ], "The source text specifies the middle and thumb contacts. Right-hand assignment is modeled.", "f"),
  technique("fp-thumb-flick", "F'", "front", ["f", "fBasic"], [
    drive("fBasic", "right", ["R_THUMB"], "Flick upward"),
    { kind: "RELEASE", hand: described("right", "fBasic"), digits: UNKNOWN, contact: UNKNOWN,
      detail: described("Right hand moves away; individual releases remain unspecified.", "fBasic") },
  ], undefined, "f"),
  single("fp-left-index", "F'", "front", "f", "left", "L_INDEX", "Left index trigger"),
  technique("fp-left-thumb-front", "F'", "front", ["f"], [
    action("STABILIZE", "f", "left", ["L_THUMB"], "Left thumb remains on F.", { contact: described("F", "f"), supportsCube: false, blocksDrive: true }),
    drive("f", "left", ["L_INDEX"], "Left-index pull"),
  ]),
  single("fp-right-index-push", "F'", "front", "f", "right", "R_INDEX", "Right index push"),
];

const byToken = new Map<ExecutionMove, TechniqueV2[]>();
for (const entry of TECHNIQUES_V2) {
  const token = entry.token.value;
  if (token === null) continue;
  const candidates = byToken.get(token) ?? [];
  candidates.push(entry);
  byToken.set(token, candidates);
}
export function techniquesForV2(token: ExecutionMove): readonly TechniqueV2[] {
  return byToken.get(token) ?? [];
}
