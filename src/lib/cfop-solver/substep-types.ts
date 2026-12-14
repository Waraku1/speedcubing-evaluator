import { type CoverageProfile } from "@/lib/experimental-execution/coverage";
import type { Profile21, Summary21 } from "../experimental-execution/v2_1/contracts";
import type { ProfileV2, SummaryV2 } from "../experimental-execution/v2/contracts";
import type { ExecutionProfileV1, ExperimentalSummaryV1 } from "../experimental-execution/contracts";
import type { CubeFace, ExecutionMove, ExecutionTurn, executionCounts, RotationMove, SliceMove, WideMove } from "../cube/executionNotation";
import type { ReferenceDemandVector } from "./substep-reference-model";
import type { F2LSlot } from "./detection";

export { CUBE_FACES, OPPOSITE, type CubeFace } from "../cube/executionNotation";
export type SearchStage = "f2l" | "oll" | "pll";

export type SearchStrategy = "shortest" | "multi-objective";
export const DEFAULT_EXTRA_TURNS = { standard: 2, deep: 4 } as const;

export type SubstepRequest = {
  facelets: string;
  stage: SearchStage;
  slot: F2LSlot;
  slices: boolean;
  wide?: boolean;
  rotations?: boolean;
  strategy?: SearchStrategy;
  extraTurns?: number;
  experimentalSliceDemand?: boolean;
  executionProfile?: ExecutionProfileV1 | ProfileV2 | Profile21 | CoverageProfile;
  depth: "standard" | "deep";
  timeBudgetMs?: number;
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
  execution?: ExperimentalSummaryV1;
  executionV2?: SummaryV2;
  coveragePoint?: import("./substep-pareto").ComparisonPoint | null;
  execution21?: Summary21;
  discoveryPhase?: "discovery" | "exploration";
};

export type SubstepResult = {
  candidates: SubstepCandidate[];
  status: "cancelled" | "searching" | "already-complete" | "optimal" | "best-found" | "time-limit" | "no-solution";
  timedOut: boolean;
  provenLength: number | null;
  elapsedMs: number;
  exploredDepth?: number;
  frameColors: Record<CubeFace, CubeFace>;
  goalScope?: string;
  comparison?: {
    phase: "discovery" | "exploration";
    experimentalSliceDemand: boolean;
    executionProfile?: ExecutionProfileV1 | ProfileV2 | Profile21 | CoverageProfile;
    extraTurns: number;
    bestKnownLength: number | null;
    turnLimit: number;
    depthLimit: number;
    budgetMs: number;
    comparableCount: number;
    unsupportedCount: number;
  };
};

export type SubstepMessage =
  | { type: "progress" | "complete"; result: SubstepResult }
  | { type: "error"; message: string };

export type SubstepWorkerRequest = SubstepRequest | { type: "cancel" };
