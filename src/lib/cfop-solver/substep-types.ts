import type { Move } from "../cube/moves";
import type { ReferenceDemandVector } from "./substep-reference-model";
import type { F2LSlot } from "./detection";

export type SliceMove = `${"M" | "E" | "S"}${"" | "'" | "2"}`;
export type SearchMove = Move | SliceMove;
export type SearchStage = "f2l" | "oll" | "pll";
export type CubeFace = "U" | "R" | "F" | "D" | "L" | "B";
export const CUBE_FACES: readonly CubeFace[] = ["U", "R", "F", "D", "L", "B"];
export const OPPOSITE: Record<CubeFace, CubeFace> = { U: "D", D: "U", F: "B", B: "F", R: "L", L: "R" };

export type SubstepRequest = {
  facelets: string;
  stage: SearchStage;
  slot: F2LSlot;
  slices: boolean;
  depth: "standard" | "deep";
  down: CubeFace;
  front: CubeFace;
};

export type CandidateAnalysis =
  | { status: "demand"; totals: ReferenceDemandVector; vectors: ReferenceDemandVector[]; experimentalProfile?: string }
  | { status: "unsupported"; moves: SliceMove[] };

export type SubstepCandidate = {
  algorithm: string;
  moves: SearchMove[];
  sliceCount: number;
  rotationCount: number;
  auf: SearchMove | null;
  playback: string[];
  analysis: CandidateAnalysis;
};

export type SubstepResult = {
  candidates: SubstepCandidate[];
  status: "searching" | "already-complete" | "optimal" | "best-found" | "time-limit" | "no-solution";
  timedOut: boolean;
  provenLength: number | null;
  elapsedMs: number;
  frameColors: Record<CubeFace, CubeFace>;
};

export type SubstepMessage =
  | { type: "progress" | "complete"; result: SubstepResult }
  | { type: "error"; message: string };
