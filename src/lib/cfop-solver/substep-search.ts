import { executionCounts, isSliceMove } from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";
import {
  ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSlotSolved, isF2LSolved, isOLLSolved,
} from "./detection";
import { analyzeSubstep } from "./substep-analysis";
import { applyNormalizedMove, finalAuf, replayNormalized, SEARCH_MOVES, selectFrame } from "./substep-frame";
import { goalPatterns } from "./substep-patterns";
import { offerSeeds } from "./substep-seeds";
import type { SubstepCandidate, SubstepRequest, SubstepResult } from "./substep-types";

const TARGET = 10;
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

  const candidates: SubstepCandidate[] = [];
  const seen = new Set<string>();
  const variantPaths = request.wide || request.rotations ? new Map<SubstepCandidate, number[]>() : null;
  let provenLength: number | null = null;
  let timedOut = false;
  let lastUpdate = -Infinity;
  let dirty = false;

  function snapshot(status: SubstepResult["status"]): SubstepResult {
    return { status, timedOut, provenLength, candidates: [...candidates], elapsedMs: performance.now() - started, frameColors };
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
      algorithm: replay.moves.join(" "), auf, analysis: analyzeSubstep(replay.moves),
    };
  }

  function finish(status: SubstepResult["status"]): SubstepResult {
    const variants: SubstepCandidate[] = [];
    if (variantPaths && candidates.length) {
      // Reserve at most two places for execution variants. Keep the rest
      // available for distinct paths through normalized cube states.
      let wideBase: SubstepCandidate | undefined;
      if (request.wide) {
        for (const base of candidates) {
          const path = variantPaths.get(base)!;
          const outer = path.findIndex(index => !isSliceMove(SEARCH_MOVES[index]));
          if (outer < 0) continue;
          const replay = replayNormalized(state, path, { wideAt: outer });
          const expected = path.reduce(applyNormalizedMove, state);
          variants.push(makeCandidate(replay, path, expected));
          wideBase = base;
          break;
        }
      }
      if (request.rotations) {
        const bases = [...candidates.filter(base => base !== wideBase), ...(wideBase ? [wideBase] : [])];
        for (const base of bases) {
          const path = variantPaths.get(base)!;
          if (path.length < 2) continue;
          const rotateBefore = Math.floor((path.length - 1) / 2);
          const expected = path.reduce(applyNormalizedMove, state);
          for (const rotation of ["x", "y", "z"] as const) {
            const replay = replayNormalized(state, path, { rotateBefore, rotation });
            if (replay.moves[rotateBefore + 1] === base.moves[rotateBefore]) continue;
            variants.push(makeCandidate(replay, path, expected));
            break;
          }
          if (variants.at(-1)?.rotationCount) break;
        }
      }
    }
    const result = snapshot(status);
    return variants.length
      ? { ...result, candidates: [...candidates.slice(0, TARGET - variants.length), ...variants] }
      : result;
  }

  function publish() {
    if (dirty && performance.now() - lastUpdate >= 125) {
      dirty = false;
      lastUpdate = performance.now();
      onProgress(snapshot("searching"));
    }
  }

  function expired() {
    if (performance.now() - started >= budgetMs) timedOut = true;
    return timedOut;
  }

  function offer(proposed: readonly number[], fromSearch = false) {
    if (candidates.length === TARGET && proposed.length >= candidates[TARGET - 1].turnCount && fromSearch) return;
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
    if (candidates.length === TARGET && path.length >= candidates[TARGET - 1].turnCount) return;
    const candidate = makeCandidate(replayNormalized(state, path), path, finalState);
    if (seen.has(candidate.algorithm)) return;
    seen.add(candidate.algorithm);
    candidates.push(candidate);
    variantPaths?.set(candidate, path);
    candidates.sort((a, b) => a.turnCount - b.turnCount);
    if (candidates.length > TARGET) {
      const removed = candidates.pop()!;
      variantPaths?.delete(removed);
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
      return finish("optimal");
    }
  }

  // Leave most of the budget to goal-directed search, even on a slow device.
  const seedDeadline = started + Math.min(600, budgetMs * 0.35);
  if (budgetMs > 0) offerSeeds(state, request, slots, offer, () => performance.now() >= seedDeadline);
  if (expired()) return finish(candidates.length ? "time-limit" : "no-solution");

  const moveCount = request.slices ? SEARCH_MOVES.length : 18;
  const patterns = goalPatterns(state, stage, slots, moveCount);
  const roots = patterns.map(pattern => pattern.start);
  const lowerBound = Math.max(...patterns.map((pattern, i) => pattern.distance[roots[i]]));
  const levels = [roots];
  const path: number[] = [];
  let nodes = 0;

  function visit(depth: number, remaining: number, axis: number, families: number): boolean {
    if ((++nodes & 1023) === 0 && expired()) return false;
    const coords = levels[depth];
    const atGoal = patterns.every((pattern, index) => pattern.distance[coords[index]] === 0);
    if (atGoal) {
      offer(path, true);
      return true;
    }
    if (!remaining) return true;
    const next = levels[depth + 1];
    for (let move = 0; move < moveCount; move++) {
      const family = Math.floor(move / 3);
      const nextAxis = AXIS[family];
      // On one axis the layers commute, including the centre-normalized
      // slice. Any repeated layer can be merged without increasing cost.
      const used = nextAxis === axis ? families : 0;
      if (used & (1 << family)) continue;
      let index = 0;
      for (; index < patterns.length; index++) {
        const pattern = patterns[index];
        next[index] = pattern.next(coords[index], move);
        if (pattern.distance[next[index]] >= remaining) break;
      }
      if (index < patterns.length) continue;
      path.push(move);
      const complete = visit(depth + 1, remaining - 1, nextAxis, used | (1 << family));
      path.pop();
      if (!complete) return false;
    }
    return true;
  }

  // A seed matching the admissible lower bound is already certified.
  if (candidates[0]?.turnCount === lowerBound) provenLength = lowerBound;
  for (let limit = lowerBound; limit <= (request.depth === "deep" ? 16 : 13); limit++) {
    if (expired()) break;
    if (provenLength !== null && candidates.length === TARGET && candidates[TARGET - 1].turnCount <= limit) break;
    while (levels.length <= limit) levels.push(new Array<number>(patterns.length));
    const complete = visit(0, limit, -1, 0);
    if (candidates[0]?.turnCount === limit) {
      provenLength = limit; // Every smaller depth was exhausted.
      dirty = true;
    }
    publish();
    if (!complete) break;
  }

  return finish(provenLength !== null ? "optimal" : candidates.length ? (timedOut ? "time-limit" : "best-found") : "no-solution");
}
