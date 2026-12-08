import type { Move } from "./moves";

export type CubeFace = "U" | "R" | "F" | "D" | "L" | "B";
export const CUBE_FACES: readonly CubeFace[] = ["U", "R", "F", "D", "L", "B"];
export const OPPOSITE: Record<CubeFace, CubeFace> = { U: "D", D: "U", F: "B", B: "F", R: "L", L: "R" };

type Suffix = "" | "'" | "2";
export type SliceFace = "M" | "E" | "S";
export type SliceMove = `${SliceFace}${Suffix}`;
export type WideMove = `${CubeFace}w${Suffix}`;
export type RotationMove = `${"x" | "y" | "z"}${Suffix}`;

// Search generators operate in the center-normalized quotient. Physical
// execution can change the center arrangement without adding search edges.
export type NormalizedMove = Move | SliceMove;
export type ExecutionTurn = NormalizedMove | WideMove;
export type ExecutionMove = ExecutionTurn | RotationMove;

const EXECUTION_TOKEN = /^(?:[URFDLB]w?|[MESxyzurfdlb])(?:'|2)?$/;

export function parseExecutionMove(value: unknown): ExecutionMove {
  const match = typeof value === "string" ? EXECUTION_TOKEN.exec(value) : null;
  if (!match || match[0] !== value) throw new Error(`Unsupported execution move: ${JSON.stringify(value)}`);
  const token = match[0];
  return (/^[urfdlb]/.test(token) ? token[0].toUpperCase() + "w" + token.slice(1) : token) as ExecutionMove;
}

export function parseExecutionAlgorithm(algorithm: string): ExecutionMove[] {
  const trimmed = algorithm.trim();
  return trimmed ? trimmed.split(/\s+/).map(parseExecutionMove) : [];
}

export function isWideMove(move: ExecutionMove): move is WideMove {
  return move[1] === "w";
}

export function isRotationMove(move: ExecutionMove): move is RotationMove {
  return /^[xyz]/.test(move);
}

export function isSliceMove(move: ExecutionMove): move is SliceMove {
  return /^[MES]/.test(move);
}

export function executionCounts(moves: readonly ExecutionMove[]) {
  let outerCount = 0;
  let sliceCount = 0;
  let wideCount = 0;
  let rotationCount = 0;
  for (const move of moves) {
    if (isRotationMove(move)) rotationCount++;
    else if (isWideMove(move)) wideCount++;
    else if (isSliceMove(move)) sliceCount++;
    else outerCount++;
  }
  return { outerCount, sliceCount, wideCount, rotationCount, turnCount: moves.length - rotationCount, actionCount: moves.length };
}

export function invertExecutionMove(move: ExecutionMove): ExecutionMove {
  if (move.endsWith("2")) return move;
  return parseExecutionMove(move.endsWith("'") ? move.slice(0, -1) : move + "'");
}

/** Cube.js names its wide moves u/d/r/l/f/b. */
export function toCubeJsMove(move: ExecutionMove): string {
  return isWideMove(move) ? move[0].toLowerCase() + move.slice(2) : move;
}
