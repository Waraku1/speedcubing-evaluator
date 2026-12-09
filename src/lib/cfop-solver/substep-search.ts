import { MODEL_21 } from "../experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "../experimental-execution/v2_1/simulate";
import { executionCounts, isSliceMove } from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";
import {
  ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSlotSolved, isF2LSolved, isOLLSolved,
} from "./detection";
import { analyzeSubstep } from "./substep-analysis";
import { applyNormalizedMove, finalAuf, normalizedPath, replayNormalized, SEARCH_MOVES, selectFrame } from "./substep-frame";
import { goalPatterns } from "./substep-patterns";
import { offerSeeds } from "./substep-seeds";
import { ParetoArchive } from "./substep-pareto";
import { MODEL_V2 } from "../experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "../experimental-execution/v2/simulate";
import { analyzeExecutionV1 } from "../experimental-execution/simulate";
import { executionComparisonPoint, executionComparisonPointV2, executionComparisonPoint21, legacyComparisonIdentity, legacyComparisonPoint } from "./substep-comparison";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "./substep-reference-model";
import { DEFAULT_EXTRA_TURNS, type SubstepCandidate, type SubstepRequest, type SubstepResult } from "./substep-types";

const TARGET = 10;
const UNSUPPORTED_LIMIT = 12;
const BUDGET = { standard: 2400, deep: 15000 };
const AXIS = [0, 0, 1, 1, 2, 2, 1, 0, 2];
const U_TURNS = [0, 1, 2];

function simplify(path: readonly number[]) {
  const result: number[] = [];
  for (const move of path) {
    const family = Math.floor(move / 3);
    let previous = result.length - 1;
    while (previous >= 0 && AXIS[Math.floor(result[previous] / 3)] === AXIS[family] &&
           Math.floor(result[previous] / 3) !== family) previous--;
    if (previous >= 0 && Math.floor(result[previous] / 3) === family) {
      // Variants are stored in the order CW, CCW, half.
      const quarter = [1, 3, 2];
      const combined = (quarter[result[previous] % 3] + quarter[move % 3]) % 4;
      if (combined) result[previous] = family * 3 + quarter.indexOf(combined);
      else result.splice(previous, 1);
    } else {
      result.push(move);
    }
  }
  return result;
}

export function searchSubstep(
  request: SubstepRequest,
  onProgress: (result: SubstepResult) => void = () => {},
  budgetMs: number = BUDGET[request.depth],
): SubstepResult {
  const steps = searchSubstepSteps(request, onProgress, () => false, budgetMs);
  let next = steps.next();
  while (!next.done) next = steps.next();
  return next.value;
}

// The worker advances this iterator in short batches. The synchronous
// entry point above uses the same traversal without scheduling overhead.
export function* searchSubstepSteps(
  request: SubstepRequest,
  onProgress: (result: SubstepResult) => void,
  cancelled: () => boolean,
  budgetMs: number = BUDGET[request.depth],
): Generator<void, SubstepResult> {
  const started = performance.now();
  const { state, frameColors } = selectFrame(request.facelets, request.down, request.front);
  const { stage, slot } = request;
  const slots = stage === "f2l" ? ALL_F2L_SLOTS.filter(
    candidate => candidate === slot || isF2LSlotSolved(state, candidate),
  ) : ALL_F2L_SLOTS;
  if (stage === "f2l" && !isAlignedCrossSolved(state).solved) {
    throw new Error("選択した D 面でクロスを完成させ、側面の色をセンターにそろえてください。");
  }
  if (stage !== "f2l" && !isF2LSolved(state).solved) {
    throw new Error(`${stage.toUpperCase()} の探索前に、選択した D 面で F2L を完成させてください。`);
  }
  if (stage === "pll" && !isOLLSolved(state)) {
    throw new Error("PLL の探索前に、選択した U 面の向きを OLL でそろえてください。");
  }

  const meetsGoal = (current: string) => {
    if (stage === "pll") return current === SOLVED_STATE;
    if (stage === "oll") return isF2LSolved(current).solved && isOLLSolved(current);
    return isAlignedCrossSolved(current).solved && slots.every(selected => isF2LSlotSolved(current, selected));
  };

  const multi = request.strategy === "multi-objective";
  const archive = multi ? new ParetoArchive<SubstepCandidate>() : null;
  const unsupported: SubstepCandidate[] = [];
  const candidates: SubstepCandidate[] = [];
  const seen = new Set<string>();
  const depthLimit = request.depth === "deep" ? 16 : 13;
  const extraTurns = request.extraTurns !== undefined && Number.isFinite(request.extraTurns)
    ? Math.max(0, Math.min(4, Math.trunc(request.extraTurns)))
    : DEFAULT_EXTRA_TURNS[request.depth];
  const executionProfile = multi ? request.executionProfile : undefined;
  const budgetScopedExecution = executionProfile?.model === MODEL_V2 || executionProfile?.model === MODEL_21;
  const experimental = multi && !executionProfile && request.experimentalSliceDemand === true;
  const frame = { down: request.down, front: request.front, colors: frameColors };
  const legacyIdentity = legacyComparisonIdentity(frame, experimental);
  const profile = experimental ? EXPERIMENTAL_SLICE_PROFILE_V1 : undefined;
  const deadline = started + budgetMs;
  const discoveryDeadline = started + budgetMs * 0.6;
  let bestKnownLength: number | null = null;
  let provenLength: number | null = null;
  let phase: "discovery" | "exploration" = "discovery";
  let timedOut = false;
  let lastUpdate = -Infinity;
  let lastYield = started;
  let dirty = false;

  function turnLimit() {
    const reference = provenLength ?? bestKnownLength;
    return reference === null ? depthLimit : Math.min(depthLimit, reference + extraTurns);
  }

  function snapshot(status: SubstepResult["status"], final = false, variants: SubstepCandidate[] = []): SubstepResult {
    const base = { status, timedOut, provenLength, elapsedMs: performance.now() - started, frameColors };
    if (!archive) {
      const retained = candidates.slice(0, TARGET - variants.length);
      return { ...base, candidates: [...retained, ...variants] };
    }
    const shownUnsupported = final
      ? [...unsupported.slice(0, UNSUPPORTED_LIMIT - variants.length), ...variants]
      : unsupported.slice(0, 2);
    return {
      ...base,
      candidates: [...(final ? archive.values() : archive.preview(TARGET - shownUnsupported.length)), ...shownUnsupported],
      comparison: {
        phase, experimentalSliceDemand: experimental, executionProfile, extraTurns, bestKnownLength,
        turnLimit: turnLimit(), depthLimit, budgetMs, comparableCount: archive.size,
        unsupportedCount: final ? shownUnsupported.length : unsupported.length,
      },
    };
  }

  function makeCandidate(replay: ReturnType<typeof replayNormalized>, path: readonly number[], expected: string): SubstepCandidate {
    if (replay.finalState !== expected || !meetsGoal(replay.finalState)) {
      throw new Error("探索手順と再生結果が一致しませんでした。");
    }
    const auf = stage === "pll" ? finalAuf(replay) : null;
    if (stage === "pll" && Boolean(auf) !== U_TURNS.includes(path[path.length - 1])) {
      throw new Error("Final AUF differs from the normalized search path.");
    }
    return {
      ...executionCounts(replay.moves), moves: replay.moves, playback: replay.playback,
      algorithm: replay.moves.join(" "), auf, analysis: analyzeSubstep(replay.moves, profile),
      ...(executionProfile?.model === MODEL_21 ? { execution21: analyzeExecution21(replay, frame, executionProfile) }
        : executionProfile?.model === MODEL_V2 ? { executionV2: analyzeExecutionV2(replay, frame, executionProfile) }
        : executionProfile ? { execution: analyzeExecutionV1(replay, frame, executionProfile) } : {}),
    };
  }

  function comparisonPoint(candidate: SubstepCandidate) {
    if (candidate.execution21) return executionComparisonPoint21(candidate.turnCount, candidate.execution21);
    if (candidate.executionV2) return executionComparisonPointV2(candidate.turnCount, candidate.executionV2);
    return candidate.execution ? executionComparisonPoint(candidate.turnCount, candidate.execution) :
      legacyComparisonPoint(candidate.turnCount, candidate.analysis, legacyIdentity);
  }

  function finish(status: SubstepResult["status"]): SubstepResult {
    const variants: SubstepCandidate[] = [];
    if (status !== "cancelled" && (request.wide || request.rotations) && (!budgetScopedExecution || !expired())) {
      const bases = archive ? [...archive.values(), ...unsupported].sort((a, b) => a.turnCount - b.turnCount) : candidates;
      // Reserve at most two places for execution variants. Keep the rest
      // available for distinct paths through normalized cube states.
      const variantBases = executionProfile ? bases.slice(0, 6) : bases;
      let wideBase: SubstepCandidate | undefined;
      let wideVariant: SubstepCandidate | undefined;
      if (request.wide) {
        for (const base of variantBases) {
          if (budgetScopedExecution && expired()) break;
          const path = normalizedPath(state, base.algorithm);
          const outer = path.findIndex(index => !isSliceMove(SEARCH_MOVES[index]));
          if (outer < 0) continue;
          const replay = replayNormalized(state, path, { wideAt: outer });
          const variant = makeCandidate(replay, path, path.reduce(applyNormalizedMove, state));
          if (!wideVariant) {
            wideVariant = variant;
            wideBase = base;
          }
          if (!executionProfile || comparisonPoint(variant)) {
            wideVariant = variant;
            wideBase = base;
            break;
          }
        }
        if (wideVariant) variants.push(wideVariant);
      }
      if (request.rotations) {
        const rotationBases = [...variantBases.filter(base => base !== wideBase), ...(wideBase ? [wideBase] : [])];
        let rotationVariant: SubstepCandidate | undefined;
        // When practical, prefer a representative with complete technique
        // coverage. Different physical axes may produce unsupported tokens.
        rotations: for (const base of rotationBases) {
          const path = normalizedPath(state, base.algorithm);
          if (path.length < 2) continue;
          const rotateBefore = Math.floor((path.length - 1) / 2);
          const expected = path.reduce(applyNormalizedMove, state);
          for (const rotation of ["x", "y", "z"] as const) {
            if (budgetScopedExecution && expired()) break rotations;
            const replay = replayNormalized(state, path, { rotateBefore, rotation });
            if (replay.moves[rotateBefore + 1] === base.moves[rotateBefore]) continue;
            const variant = makeCandidate(replay, path, expected);
            rotationVariant ??= variant;
            if (!executionProfile || comparisonPoint(variant)) {
              rotationVariant = variant;
              break rotations;
            }
          }
        }
        if (rotationVariant) variants.push(rotationVariant);
      }
    }

    if (archive) {
      const unsupportedVariants = variants.filter(candidate => {
        const point = comparisonPoint(candidate);
        if (!point) return true;
        archive.offer(candidate, point);
        return false;
      });
      return snapshot(status, true, unsupportedVariants);
    }
    return snapshot(status, true, variants);
  }

  function publish(heartbeat = false) {
    const elapsed = performance.now() - lastUpdate;
    if ((dirty && elapsed >= 125) || (heartbeat && elapsed >= 500)) {
      dirty = false;
      lastUpdate = performance.now();
      onProgress(snapshot("searching"));
    }
  }

  function expired(now = performance.now()) {
    if (now >= deadline) timedOut = true;
    return timedOut;
  }

  function offer(proposed: readonly number[], fromSearch = false) {
    if (!multi && candidates.length === TARGET && proposed.length >= candidates[TARGET - 1].turnCount && fromSearch) return;
    let path = fromSearch ? [...proposed] : simplify(proposed);
    if (!path.length) return;
    const states = [state];
    for (let i = 0; i < path.length; i++) {
      const next = applyNormalizedMove(states[i], path[i]);
      const repeat = states.indexOf(next);
      if (repeat >= 0) {
        // Eliminate identity loops, including those that only rotate the cube.
        if (fromSearch) return;
        path = simplify([...path.slice(0, repeat), ...path.slice(i + 1)]);
        states.length = 1;
        i = -1;
      } else {
        states.push(next);
        if (meetsGoal(next)) {
          path.length = i + 1;
          break;
        }
      }
    }
    const finalState = states.at(-1)!;
    if (!path.length || !meetsGoal(finalState)) return;
    if (!multi && candidates.length === TARGET && path.length >= candidates[TARGET - 1].turnCount) return;
    if (multi && bestKnownLength !== null && path.length > Math.max(bestKnownLength, turnLimit())) return;

    if (budgetScopedExecution && bestKnownLength !== null && expired()) return;
    const replay = replayNormalized(state, path);
    const algorithm = replay.moves.join(" ");
    if (archive ? archive.has(algorithm) || unsupported.some(item => item.algorithm === algorithm) : seen.has(algorithm)) return;
    const candidate = makeCandidate(replay, path, finalState);
    if (bestKnownLength === null || path.length < bestKnownLength) {
      bestKnownLength = path.length;
      if (archive) {
        const ceiling = Math.max(bestKnownLength, turnLimit());
        archive.keepThrough(ceiling);
        while (unsupported.length && unsupported[unsupported.length - 1].turnCount > ceiling) unsupported.pop();
      }
    }

    if (archive) {
      candidate.discoveryPhase = phase;
      const objectives = comparisonPoint(candidate);
      if (objectives) {
        if (!archive.offer(candidate, objectives)) return;
      } else {
        unsupported.push(candidate);
        unsupported.sort((a, b) => a.turnCount - b.turnCount || (a.algorithm < b.algorithm ? -1 : 1));
        if (unsupported.length > UNSUPPORTED_LIMIT) unsupported.pop();
      }
    } else {
      seen.add(candidate.algorithm);
      candidates.push(candidate);
      candidates.sort((a, b) => a.turnCount - b.turnCount);
      if (candidates.length > TARGET) candidates.pop();
    }
    dirty = true;
    publish();
  }

  if (meetsGoal(state)) return finish("already-complete");
  if (stage === "pll") {
    const auf = U_TURNS.find(move => applyNormalizedMove(state, move) === SOLVED_STATE);
    if (auf !== undefined) {
      offer([auf]);
      provenLength = 1;
      if (!multi || extraTurns === 0) return finish(multi ? "best-found" : "optimal");
    }
  }

  const seedDeadline = started + Math.min(600, budgetMs * 0.35);
  if (budgetMs > 0) offerSeeds(state, request, slots, offer, () => performance.now() >= seedDeadline);
  yield;
  if (cancelled()) return finish("cancelled");
  if (expired()) return finish(bestKnownLength !== null ? "time-limit" : "no-solution");

  const moveCount = request.slices ? SEARCH_MOVES.length : 18;
  const patterns = goalPatterns(state, stage, slots, moveCount);
  const roots = patterns.map(pattern => pattern.start);
  const lowerBound = Math.max(...patterns.map((pattern, i) => pattern.distance[roots[i]]));
  const levels = [roots, ...Array.from({ length: depthLimit }, () => new Array<number>(patterns.length))];
  const naturalOrder = Array.from({ length: moveCount }, (_, index) => index);
  const referenceOrder = executionProfile ? [...naturalOrder].reverse() : multi ? naturalOrder.map(index => {
    const reference = analyzeSubstep([SEARCH_MOVES[index]], profile);
    return { index, finger: reference.status === "demand" ? reference.totals.fingerDemand : Infinity };
  }).sort((a, b) => a.finger - b.finger || a.index - b.index).map(entry => entry.index) : naturalOrder;

  // Reuse the pattern coordinates and same-axis grammar from shortest IDA*.
  // An explicit stack lets the worker take cancellation between batches.
  function* visit(limit: number, exploration: boolean): Generator<void, "exhausted" | "found" | "paused"> {
    const path: number[] = [];
    const cursor = new Uint8Array(limit + 1);
    const axes = new Int8Array(limit + 1);
    const families = new Uint16Array(limit + 1);
    axes[0] = -1;
    let iterations = 0;
    let depth = 0;
    while (depth >= 0) {
      if ((++iterations & 255) === 0) {
        let now = performance.now();
        if (now - lastYield >= 12) {
          publish(true);
          yield;
          lastYield = now = performance.now();
        }
        if (cancelled() || expired(now) ||
          (multi && !exploration && bestKnownLength !== null && now >= discoveryDeadline)) return "paused";
      }
      const coords = levels[depth];
      const remaining = (exploration ? Math.min(limit, turnLimit()) : limit) - depth;
      if (cursor[depth] === 0 && remaining >= 0 &&
        patterns.every((pattern, index) => pattern.distance[coords[index]] === 0)) {
        offer(path, true);
        if (multi && !exploration && bestKnownLength === depth) return "found";
      } else if (remaining > 0 && cursor[depth] < moveCount) {
        // Use cheap single-action reference estimates only to order some
        // passes. Admissible cube distances are the only cost bound.
        const order = exploration && depth % 2 === 0 ? referenceOrder : naturalOrder;
        const move = order[cursor[depth]++];
        const family = Math.floor(move / 3);
        const axis = AXIS[family];
        const used = axis === axes[depth] ? families[depth] : 0;
        if (used & (1 << family)) continue;
        const next = levels[depth + 1];
        let index = 0;
        for (; index < patterns.length; index++) {
          const pattern = patterns[index];
          next[index] = pattern.next(coords[index], move);
          if (pattern.distance[next[index]] >= remaining) break;
        }
        if (index < patterns.length) continue;
        path.push(move);
        depth++;
        axes[depth] = axis;
        families[depth] = used | (1 << family);
        cursor[depth] = 0;
        continue;
      }
      depth--;
      path.pop();
    }
    return "exhausted";
  }

  if (bestKnownLength === lowerBound) provenLength = lowerBound;
  let exhaustedThrough = lowerBound - 1;
  for (let limit = lowerBound; limit <= depthLimit; limit++) {
    if (expired() || cancelled()) break;
    if (multi && (provenLength !== null || (bestKnownLength !== null && performance.now() >= discoveryDeadline))) break;
    if (!multi && provenLength !== null && candidates.length === TARGET && candidates[TARGET - 1].turnCount <= limit) break;
    const traversal = yield* visit(limit, false);
    if (bestKnownLength === limit) {
      // All smaller depths were exhausted or ruled out by the admissible bound.
      provenLength = limit;
      dirty = true;
    }
    if (traversal === "exhausted") exhaustedThrough = limit;
    publish();
    if (traversal !== "exhausted") break;
  }

  if (multi && bestKnownLength !== null && !cancelled() && !expired()) {
    phase = "exploration";
    dirty = true;
    publish();
    const limit = turnLimit();
    yield* visit(limit, true);
    if (bestKnownLength === exhaustedThrough + 1) provenLength = bestKnownLength;
  }

  if (cancelled()) return finish("cancelled");
  const status = !multi && provenLength !== null ? "optimal"
    : bestKnownLength !== null ? (timedOut ? "time-limit" : "best-found") : "no-solution";
  return finish(status);
}
