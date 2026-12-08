import type { CubeFace, ExecutionMove, ExecutionTurn, executionCounts, RotationMove, SliceMove, WideMove } from "../cube/executionNotation";
import type { ReferenceDemandVector } from "./substep-reference-model";
import type { F2LSlot } from "./detection";

export { CUBE_FACES, OPPOSITE, type CubeFace } from "../cube/executionNotation";
export type SearchStage = "f2l" | "oll" | "pll";

export type SubstepRequest = {
  facelets: string;
  stage: SearchStage;
  slot: F2LSlot;
  slices: boolean;
  wide?: boolean;
  rotations?: boolean;
  depth: "standard" | "deep";
  down: CubeFace;
  front: CubeFace;
};

export type CandidateAnalysis =
  | { status: "demand"; totals: ReferenceDemandVector; vectors: ReferenceDemandVector[]; experimentalProfile?: string }
  | { status: "unsupported"; moves: (WideMove | RotationMove | SliceMove)[] };

export type SubstepCandidate = ReturnType<typeof executionCounts> & {
  algorithm: string;
  moves: ExecutionMove[];
  auf: ExecutionTurn | null;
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
