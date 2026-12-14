import { isAlignedCrossSolved, isF2LSolved, isOLLSolved, type F2LSlot } from "../cfop-solver/detection";
import { recognizeF2LCase } from "../cfop-solver/substep-f2l-seed";
import { SOLVED_STATE } from "../cube/moves";
import { centerKey } from "../goal-search/physical";
import signatures from "./signatures-v1.json";
import { ollSignature, pllSignature } from "./signature";

export const caseRegistryVersion = "cfop-case-recognition-v1";
export const caseSources = { oll: "https://jperm.net/algs/oll", pll: "https://jperm.net/algs/pll" } as const;
const oll: Readonly<Record<string, string>> = signatures.oll;
const pll: Readonly<Record<string, string>> = signatures.pll;
const ollNicknames: Readonly<Record<string, string>> = {
  21: "H", 22: "Pi", 23: "Headlights", 24: "Chameleon", 25: "Bowtie", 26: "Anti-Sune", 27: "Sune",
};
const ollSkip = ollSignature(SOLVED_STATE);
const aufOnly = pllSignature(SOLVED_STATE);

export type CaseClassification =
  | { kind: "not-applicable" }
  | { kind: "skip"; phase: "F2L" | "OLL" | "PLL" }
  | { kind: "auf"; phase: "PLL" }
  | { kind: "f2l"; number: number; corner: string; edge: string }
  | { kind: "extraction"; corner: string; edge: string }
  | { kind: "named"; phase: "OLL" | "PLL"; name: string };

export function classifyCfopCase(state: string, phase: "f2l" | "oll" | "pll", slot: F2LSlot = "FR"): CaseClassification {
  if (centerKey(state) !== "URFDLB" || !isAlignedCrossSolved(state).solved) return { kind: "not-applicable" };
  if (phase === "f2l") {
    const result = recognizeF2LCase(state, slot);
    if (result.category === "solved") return { kind: "skip", phase: "F2L" };
    const pieces = { corner: result.corner.positionName, edge: result.edge.positionName };
    return result.number === null ? { kind: "extraction", ...pieces } : { kind: "f2l", number: result.number, ...pieces };
  }
  if (!isF2LSolved(state).solved) return { kind: "not-applicable" };
  if (phase === "oll") {
    const key = ollSignature(state);
    if (key === ollSkip) return { kind: "skip", phase: "OLL" };
    const number = oll[key];
    if (!number) return { kind: "not-applicable" };
    const nickname = ollNicknames[number];
    return { kind: "named", phase: "OLL", name: nickname ? `${number} — ${nickname}` : number };
  }
  if (!isOLLSolved(state)) return { kind: "not-applicable" };
  const key = pllSignature(state);
  if (key === aufOnly) return state === SOLVED_STATE ? { kind: "skip", phase: "PLL" } : { kind: "auf", phase: "PLL" };
  return pll[key] ? { kind: "named", phase: "PLL", name: pll[key] } : { kind: "not-applicable" };
}
