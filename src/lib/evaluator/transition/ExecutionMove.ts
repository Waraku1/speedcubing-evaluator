import type { Face, Move } from "../../cube/cube";

export type SliceFace = "M" | "E" | "S";
export type SliceExecutionMove = `${SliceFace}${"" | "'" | "2"}`;
export type ExecutionMove = Move | SliceExecutionMove;

export function executionFace(move: ExecutionMove): Face | SliceFace {
  if (typeof move === "string") {
    const suffix = move.slice(1);
    if (suffix === "" || suffix === "'" || suffix === "2") {
      const face = move[0];
      switch (face) {
        case "U": case "R": case "F": case "D": case "L": case "B":
        case "M": case "E": case "S":
          return face;
      }
    }
  }
  throw new Error(`Unsupported execution move: ${JSON.stringify(move)}`);
}

export function isSliceExecutionMove(move: ExecutionMove): move is SliceExecutionMove {
  const face = executionFace(move);
  return face === "M" || face === "E" || face === "S";
}
