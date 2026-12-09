import type { Digit } from "../v2/contracts";
import type { Capability, Compatibility21, Hold, State21, Technique21 } from "./contracts";

const CAPABILITIES: Record<Hold, readonly Capability[]> = {
  neutral: ["top"], "front-access": ["front", "top"], "bottom-access": ["bottom", "top"],
  "slice-access": ["slice", "top"], "back-access": ["back", "top"],
  "right-side": ["right-wrist", "top"], "left-side": ["left-wrist", "top"],
};
const ENTRIES: Record<Capability, Hold> = {
  top: "neutral", front: "front-access", bottom: "bottom-access", slice: "slice-access",
  back: "back-access", "right-wrist": "right-side", "left-wrist": "left-side",
};
export function capabilitiesFor(hold: Hold | null): readonly Capability[] {
  return hold === null ? [] : CAPABILITIES[hold];
}

export type GripCheck = Readonly<{
  result: Compatibility21;
  reason: string;
  entry: Hold | null;
}>;

export function checkGrip21(state: State21, technique: Technique21): GripCheck {
  const released = new Set<Digit>();
  let unknownDriveAvailability = false;
  for (const primitive of technique.primitives) {
    if (primitive.kind === "RELEASE") for (const digit of primitive.digits.value ?? []) released.add(digit);
    if (primitive.kind === "DRIVE") {
      const availability = (primitive.digits.value ?? []).filter(digit => !released.has(digit))
        .map(digit => state.fingers[digit].availability.value);
      if (availability.includes("blocked")) {
        return { result: "CONFLICT", reason: "A named drive digit has a carried support reservation.", entry: null };
      }
      unknownDriveAvailability ||= availability.includes(null);
    }
    if (primitive.contact.value !== null && primitive.contact.value !== "NONE" &&
      primitive.digits.value?.some(digit => state.fingers[digit].availability.value === "blocked" &&
        state.fingers[digit].contact.value !== null && state.fingers[digit].contact.value !== primitive.contact.value &&
        !released.has(digit))) {
      return { result: "CONFLICT", reason: "A reserved support digit has a conflicting known contact.", entry: null };
    }
  }
  const hold = state.hold.value;
  const target = ENTRIES[technique.capability];
  if (hold === null) return { result: "UNKNOWN", reason: "The underlying hold is unknown; use a declared hypothetical setup.", entry: target };
  if (!state.capabilities.includes(technique.capability)) {
    return { result: "CONFLICT", reason: "The carried hold does not provide the required capability.", entry: target };
  }
  if (technique.requiredWrist) {
    const phase = state.wrist[technique.requiredWrist.hand].value;
    if (phase === null) return { result: "UNKNOWN", reason: "The wrist phase is unknown; establish a modeled entry phase.", entry: target };
    if (phase !== technique.requiredWrist.phase.value) {
      return { result: "CONFLICT", reason: "The known wrist phase conflicts with the required starting phase.", entry: target };
    }
  }
  if (unknownDriveAvailability) {
    return { result: "UNKNOWN", reason: "The hold supports this action, but named digit availability is unobserved. The drive is hypothetical; no automatic reposition is inferred.", entry: null };
  }
  return { result: "COMPATIBLE", reason: "Carried capabilities meet the abstract requirements; unstated finger contacts stay unknown.", entry: null };
}
