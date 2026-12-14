import { coverageAnalysis, isCoverage } from "@/lib/experimental-execution/coverage";
import { LEGACY_SEARCH_BUDGET, resolveEngineBudget } from "../cfop-solver/timeBudget";
import { analyzeSubstep } from "../cfop-solver/substep-analysis";
import { executionComparisonPoint, executionComparisonPoint21, executionComparisonPointV2, legacyComparisonIdentity, legacyComparisonPoint, scopeComparison } from "../cfop-solver/substep-comparison";
import { ParetoArchive } from "../cfop-solver/substep-pareto";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "../cfop-solver/substep-reference-model";
import { DEFAULT_EXTRA_TURNS, type SubstepCandidate, type SubstepRequest, type SubstepResult } from "../cfop-solver/substep-types";
import { executionCounts, type ExecutionMove } from "../cube/executionNotation";
import { analyzeExecutionV1 } from "../experimental-execution/simulate";
import { analyzeExecutionV2 } from "../experimental-execution/v2/simulate";
import { MODEL_V2 } from "../experimental-execution/v2/contracts";
import { analyzeExecution21 } from "../experimental-execution/v2_1/simulate";
import { MODEL_21 } from "../experimental-execution/v2_1/contracts";
import type { SolvingFrameV1 } from "../experimental-execution/contracts";
import { fixedPatterns } from "./fixed-patterns";
import { visitDepth } from "./ida";
import { applyPhysical, physicalMove } from "./physical";
import { prepareGoal, verifyGoalReplay, type FixedInput } from "./registry";

export const SEARCH_BUDGET = LEGACY_SEARCH_BUDGET;
export type GoalRequest = FixedInput & Pick<SubstepRequest, "depth" | "timeBudgetMs" | "strategy" | "executionProfile" | "extraTurns" | "experimentalSliceDemand">;
export type GoalResult = SubstepResult & { goalScope: string; playbackStart: string; budgetMs: number; depthLimit: number };

export function comparisonForGoal(candidate: SubstepCandidate, frame: SolvingFrameV1, scope: string, sliceDemand: boolean) {
  const point = candidate.coveragePoint !== undefined ? candidate.coveragePoint : candidate.execution21 ? executionComparisonPoint21(candidate.turnCount, candidate.execution21)
    : candidate.executionV2 ? executionComparisonPointV2(candidate.turnCount, candidate.executionV2)
    : candidate.execution ? executionComparisonPoint(candidate.turnCount, candidate.execution)
    : legacyComparisonPoint(candidate.turnCount, candidate.analysis, legacyComparisonIdentity(frame, sliceDemand));
  return scopeComparison(point, scope);
}

export function* searchGoalSteps(request: GoalRequest, onProgress: (result: GoalResult) => void, cancelled: () => boolean,
  budgetMs: number = SEARCH_BUDGET[request.depth]): Generator<void, GoalResult> {
  if (!Object.hasOwn(SEARCH_BUDGET, request.depth)) throw new Error("Unknown search budget.");
  const started = performance.now();
  const goal = prepareGoal(request);
  const { descriptor, state, frame, scope } = goal;
  if (goal.blocked) throw new Error(goal.blocked);
  const depthLimit = descriptor.depth[request.depth === "standard" ? 0 : 1];
  const bounded = resolveEngineBudget(request.depth, request.timeBudgetMs, budgetMs);
  const deadline = started + bounded;
  const elapsed = () => performance.now() - started;
  const expired = () => performance.now() >= deadline;
  const multi = request.strategy === "multi-objective";
  const archive = multi ? new ParetoArchive<SubstepCandidate>() : null;
  let incomplete: SubstepCandidate[] = [];
  let shortest: SubstepCandidate | null = null;
  let exploredDepth: number | undefined;
  let lastProgress = -Infinity;
  let best: number | null = null;
  let proven: number | null = null;
  let phase: "discovery" | "exploration" = "discovery";
  const profile = request.executionProfile;
  const sliceDemand = !profile && request.experimentalSliceDemand === true;
  const extraTurns = Number.isFinite(request.extraTurns) ? Math.max(0, Math.min(4, Math.trunc(request.extraTurns!)))
    : DEFAULT_EXTRA_TURNS[request.depth];
  const ceiling = () => best === null ? depthLimit : Math.min(depthLimit, best + extraTurns);
  const snapshot = (status: GoalResult["status"]): GoalResult => {
    const partial = status === "searching";
    const candidates = archive
      ? partial ? [...archive.preview(8), ...incomplete.slice(0, 2)] : [...archive.values(), ...incomplete]
      : shortest ? [shortest] : [];
    return {
      status, timedOut: status === "time-limit", provenLength: proven, elapsedMs: elapsed(),
      exploredDepth, frameColors: frame.colors, goalScope: scope, playbackStart: state, budgetMs: bounded, depthLimit, candidates,
      ...(multi ? { comparison: { phase, experimentalSliceDemand: sliceDemand, executionProfile: profile,
        extraTurns, bestKnownLength: best, turnLimit: ceiling(), depthLimit, budgetMs: bounded,
        comparableCount: archive!.size, unsupportedCount: incomplete.length } } : {}),
    };
  };
  const progress = () => {
    lastProgress = performance.now();
    onProgress(snapshot("searching"));
  };
  if (cancelled()) return snapshot("cancelled");
  if (goal.meets(state)) { proven = 0; return snapshot("already-complete"); }
  const patterns = yield* fixedPatterns(goal, { progress, pause: () => cancelled() || expired() });
  if (!patterns) return snapshot(cancelled() ? "cancelled" : "time-limit");
  const bound = Math.max(...patterns.map(pattern => pattern.distance[pattern.start]));
  if (bound === 255) return snapshot("no-solution");

  const alphabet = descriptor.allowed;
  const permutations = alphabet.map(move => physicalMove(move).stickers);
  const order = alphabet.map((_, index) => index);
  const families = [...new Set(alphabet.map(move => move.replace(/['2]$/, "")))];
  const family = alphabet.map(move => families.indexOf(move.replace(/['2]$/, "")));
  const axes = families.map((_, index) => index); // Collapse adjacent turns of just one physical layer family.
  const explored = new Set<string>();

  function offer(path: readonly number[]) {
    const terminal = path.reduce((current, move) => applyPhysical(current, permutations[move]), state);
    if (!goal.meets(terminal)) return "continue";
    const moves = path.map(move => alphabet[move]);
    const algorithm = moves.join(" ");
    if (explored.has(algorithm)) return "terminal";
    if (cancelled() || expired()) return "terminal";
    const replay = verifyGoalReplay(goal, moves);
    if (replay.terminal !== terminal) throw new Error("Physical transition disagrees with independent replay.");
    if (explored.size < 4096) explored.add(algorithm);
    const final = moves.at(-1);
    const auf = final && (descriptor.id === "zz-pll" || descriptor.id === "cmll") && /^U[2']?$/.test(final)
      ? final as Extract<ExecutionMove, `U${string}`> : null;
    const candidate: SubstepCandidate = {
      ...executionCounts(moves), algorithm, moves, playback: replay.playback, auf,
      analysis: analyzeSubstep(moves, sliceDemand ? EXPERIMENTAL_SLICE_PROFILE_V1 : undefined),
      ...(isCoverage(profile) ? {coveragePoint:coverageAnalysis(replay,frame,profile).point}
        : profile?.model === MODEL_21 ? { execution21: analyzeExecution21(replay, frame, profile) }
        : profile?.model === MODEL_V2 ? { executionV2: analyzeExecutionV2(replay, frame, profile) }
        : profile ? { execution: analyzeExecutionV1(replay, frame, profile) } : {}),
      discoveryPhase: phase,
    };
    if (best === null || path.length < best) {
      shortest = candidate;
      best = path.length;
      archive?.keepThrough(ceiling());
      incomplete = incomplete.filter(value => value.turnCount <= ceiling());
    }
    if (archive) {
      const point = comparisonForGoal(candidate, frame, scope, sliceDemand);
      if (point) archive.offer(candidate, point);
      else {
        incomplete.push(candidate);
        incomplete.sort((a, b) => a.turnCount - b.turnCount || a.algorithm.localeCompare(b.algorithm));
        if (incomplete.length > 12) incomplete.pop();
      }
    }
    if (request.timeBudgetMs !== undefined && performance.now() - lastProgress >= 125) progress();
    return phase === "discovery" ? "found" : "terminal";
  }

  function visit(limit: number, exploration: boolean) {
    return visitDepth({ patterns: patterns!, naturalOrder: order, alternateOrder: [...order].reverse(), family, axis: axes,
      limit, exploration, ceiling, goal: offer, control: { progress, pause: () => cancelled() || expired() } });
  }
  for (let limit = bound; limit <= depthLimit && !cancelled() && !expired(); limit++) {
    exploredDepth = limit;
    const result = yield* visit(limit, false);
    if (result === "found") { proven = best; break; }
    if (result === "paused") break;
  }
  if (multi && proven !== null && !expired() && !cancelled()) {
    phase = "exploration";
    progress();
    yield;
    exploredDepth = ceiling();
    yield* visit(exploredDepth, true);
  }
  if (cancelled()) return snapshot("cancelled");
  if (expired()) return snapshot("time-limit");
  return snapshot(proven === null ? "no-solution" : multi ? "best-found" : "optimal");
}

export function searchGoal(request: GoalRequest, budgetMs?: number) {
  const iterator = searchGoalSteps(request, () => {}, () => false, budgetMs);
  let step = iterator.next();
  while (!step.done) step = iterator.next();
  return step.value;
}
