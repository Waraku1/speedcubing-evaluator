import type { F2LSlot } from "../cfop-solver/detection";
import type { SearchStage, SearchStrategy } from "../cfop-solver/substep-types";
import type { GoalId, Method } from "../goal-search/registry";
import { generateScramble, type SolverInput } from "./solverInput";

type Settings = Pick<SolverInput, "basis" | "down" | "front"> & {
  strategy: SearchStrategy; depth: "standard"; slot: F2LSlot; extra: number; model: "legacy" | "v2.1";
  slices: boolean; sliceDemand: boolean;
};
export type ExampleCode = "beyond-shortest" | "human-execution" | "roux-lse" | "zz-eocross";
type Example = Settings & { id: ExampleCode; version: 1; label: string; description: string; scramble: string } &
  ({ method: "cfop"; stage: SearchStage } | { method: Method; stage: GoalId });

const defaults = {
  version: 1, basis: "canonical", down: "D", front: "F", strategy: "shortest", depth: "standard",
  slot: "FR", extra: 2, model: "legacy", slices: true, sliceDemand: false,
} as const;

export const SOLVER_EXAMPLES: readonly Example[] = [
  { ...defaults, id: "beyond-shortest", label: "01 · Beyond shortest", method: "cfop", stage: "f2l", strategy: "multi-objective",
    scramble: "R U R' U2 R U R'", description: "最短手順と、少し長い候補の参考推定値を比較します。" },
  { ...defaults, id: "human-execution", label: "02 · Human execution", method: "cfop", stage: "oll", model: "v2.1", strategy: "multi-objective",
    scramble: "R U R' U R U2 R'", description: "Sune 由来の OLL で、手首駆動と持ち替えのモデルを確認します。" },
  { ...defaults, id: "roux-lse", label: "03 · Roux LSE", method: "roux", stage: "lse", basis: "spatial",
    scramble: "M U M2", description: "センターが移動した状態から、M と U で最後の 6 エッジを揃えます。" },
  { ...defaults, id: "zz-eocross", label: "04 · ZZ EOCross", method: "zz", stage: "eocross",
    scramble: "F R", description: "全エッジの向きと D クロスを同時に揃えます。" },
];

export function exampleId(example: Example) { return `${example.id}-v${example.version}`; }
export function findExample(id: string) { return SOLVER_EXAMPLES.find(example => exampleId(example) === id); }

export function loadExample(example: Example) {
  const { basis, down, front } = example;
  return { ...example, facelets: generateScramble(example.scramble, { basis, down, front }, example.method).facelets };
}
