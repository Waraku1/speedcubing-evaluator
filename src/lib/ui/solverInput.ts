import { selectFrame, canonicalPlaybackInput, replayExecution } from "../cfop-solver/substep-frame";
import { assertPhysicallySolvableCubeFaceletsV1 } from "../cube/cubeFaceletValidationV1";
import { CUBE_FACES, parseExecutionAlgorithm, type CubeFace } from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";
import { absoluteColors, assertFixedFacelets, centerKey, fixedFrame, type InputBasis } from "../goal-search/physical";

export type SolverMethod = "cfop" | "roux" | "zz";
export type SolverInput = Readonly<{ facelets: string; basis: InputBasis; down: CubeFace; front: CubeFace }>;

const standardColors = Object.fromEntries(CUBE_FACES.map(face => [face, face])) as Record<CubeFace, CubeFace>;

export function canonicalFacelets(facelets: string) {
  assertFixedFacelets(facelets);
  const canonical = canonicalPlaybackInput(facelets, standardColors);
  assertPhysicallySolvableCubeFaceletsV1(canonical);
  return canonical;
}

export function generateScramble(notation: string, input: Pick<SolverInput, "basis" | "down" | "front">, method: SolverMethod) {
  // Parse the entire sequence before creating a preview or changing committed input.
  const moves = parseExecutionAlgorithm(notation);
  if (!moves.length) throw new Error("スクランブルを入力してください。");
  const frame = fixedFrame(input.down, input.front);
  const basis = method === "cfop" ? "canonical" : input.basis;
  const solved = basis === "spatial" ? absoluteColors(SOLVED_STATE, frame.colors) : SOLVED_STATE;
  const physical = replayExecution(solved, moves).playback.at(-1)!;
  assertFixedFacelets(physical);
  const facelets = method === "cfop" ? canonicalFacelets(physical) : physical;
  if (method === "cfop") selectFrame(facelets, input.down, input.front);
  return { notation: moves.join(" "), physical, facelets, basis, centers: centerKey(physical) };
}

/** Explicit cross-method transfer. Only CFOP requires an upright canonical input copy. */
export function transferSolverInput(source: SolverInput, destination: SolverMethod): SolverInput {
  const facelets = source.facelets.trim().toUpperCase();
  assertFixedFacelets(facelets);
  if (destination === "cfop") return { ...source, facelets: canonicalFacelets(facelets), basis: "canonical" };
  return { ...source, facelets };
}
