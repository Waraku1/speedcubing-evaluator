/**
 * A separate, deliberately uncalibrated comparison baseline.
 * Do not use as a replacement for canonical Demand or evidence-grounded observations.
 * Values are defined reference costs, not measurements of human performance.
 */
import { parseExecutionMove, type ExecutionMove } from "../cube/executionNotation";

export const REFERENCE_COST_MODEL_V1 = "unclipped-layer-reference-cost-v1" as const;
export type ReferenceCostVector = Readonly<{
  fingerCost: number;
  gripCost: number;
  orientationCost: number;
  continuityCost: number;
}>;
type Layer = "U" | "R" | "F" | "D" | "L" | "B" | "M" | "E" | "S";
type Load = readonly [number, number, number, number];
// Frozen copies of legacy outer and experimental slice input coefficients.
// A separate versioned policy intentionally does not inherit future changes.
const LOAD: Readonly<Record<Layer, Load>> = {
  U: [.8,.1,0,.1], R: [1,.1,0,.1], D: [1.2,.3,.2,.3],
  L: [1.2,.3,.2,.3], F: [1.5,1,.5,.8], B: [2,1.5,1,1.2],
  M: [1,.1,0,.1], E: [2,1.5,1,1.2], S: [1.5,1,.5,.8],
};
const WIDE_SLICE: Readonly<Record<string, Layer>> = { U:"E", D:"E", R:"M", L:"M", F:"S", B:"S" };

export function referenceCostForMove(input: ExecutionMove): ReferenceCostVector {
  const move = parseExecutionMove(input);
  const q = move.endsWith("2") ? 2 : 1;
  if (/^[xyz]/.test(move)) {
    // Explicit convention: a whole-cube rotation has no layer-turn finger
    // cost, one nominal handling/interruption cost per token, and q units
    // of orientation cost. This does not assert that no fingers are used.
    return { fingerCost:0, gripCost:1, orientationCost:q, continuityCost:1 };
  }
  const outer = LOAD[move[0] as Layer];
  const slice = move[1] === "w" ? LOAD[WIDE_SLICE[move[0]]] : undefined;
  // Wide costs use the maximum component coefficient, not their sum:
  // simultaneous layers are treated as one nominal operation.
  const load = outer.map((v,i) => Math.max(v,slice?.[i] ?? 0));
  return { fingerCost:.6 * q * load[0], gripCost:2 * q * load[1],
    orientationCost:.1 * q * load[2], continuityCost:q * load[3] };
}
export function referenceCostAnalysis(moves: readonly ExecutionMove[]) {
  const steps = moves.map(referenceCostForMove);
  const totals = steps.reduce((a,b) => ({
    fingerCost:a.fingerCost+b.fingerCost, gripCost:a.gripCost+b.gripCost,
    orientationCost:a.orientationCost+b.orientationCost, continuityCost:a.continuityCost+b.continuityCost,
  }),{fingerCost:0,gripCost:0,orientationCost:0,continuityCost:0});
  return {model:REFERENCE_COST_MODEL_V1,evidence:"MODEL_ASSUMPTION" as const,steps,totals};
}
