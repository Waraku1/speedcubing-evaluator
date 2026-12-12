import { CUBE_FACES, parseExecutionMove, type ExecutionMove } from "@/lib/cube/executionNotation";
import { SOLVED_STATE, type Move } from "@/lib/cube/moves";
import { applyPhysical, centerKey, physicalMove } from "@/lib/goal-search/physical";
import { replayExecution } from "@/lib/cfop-solver/substep-frame";
import { isAlignedCrossSolved, isF2LSlotSolved } from "@/lib/cfop-solver/detection";
import type { CompleteCandidate, Segment } from "./cfop-playback";

const yaw = [null, "y", "y2", "y'"] as const;
function oriented(state: string, direction: number) {
  const rotation = yaw[direction];
  return rotation ? applyPhysical(state, physicalMove(rotation).stickers) : state;
}
const centers = yaw.map((_, direction) => centerKey(oriented(SOLVED_STATE, direction)));
export function conjugate(move: Move, direction: number) {
  const face = CUBE_FACES[centers[direction].indexOf(move[0])];
  return parseExecutionMove(face + move.slice(1));
}

type Path = { direction: number; changes: number; cost: number; frames: number[] };
export function chooseFrames(candidate: CompleteCandidate) {
  let paths: Path[] = [{direction:0, changes:0, cost:0, frames:[]}];
  for (const row of candidate.segments) {
    const next = new Map<string, Path>();
    for (const path of paths) {
      for (const [direction] of yaw.entries()) {
        const rotate = path.direction !== direction;
        if (rotate && !row.moves.length) continue;
        const changes = path.changes + Number(rotate);
        // Reserve room for restoring the canonical frame.
        if (changes + Number(direction !== 0) > 3) continue;
        let cost = path.cost + Number(rotate) * 4;
        for (const move of row.moves) {
          const face = conjugate(move, direction)[0];
          cost += face === "B" ? 3 : face === "L" ? 1 : 0;
        }
        const key = direction + "/" + changes;
        if (cost < (next.get(key)?.cost ?? Infinity)) {
          next.set(key, {direction, changes, cost, frames:[...path.frames, direction]});
        }
      }
    }
    paths = [...next.values()];
  }
  const score = (path: Path) => path.cost + Number(path.direction !== 0) * 4;
  return paths.filter(path => path.changes).sort((a,b) => score(a) - score(b) || a.changes - b.changes)[0]?.frames;
}

type ExecutionSegment = Omit<Segment,"moves"> & {moves: readonly ExecutionMove[]; direction:number};
export type ExecutionPlan = {
  parent: CompleteCandidate; variant: boolean; id:string; moves:readonly ExecutionMove[];
  playback:readonly string[]; segments: ExecutionSegment[];
};
export function verifySlotBoundaries(parent: CompleteCandidate) {
  const solved = new Set<NonNullable<Segment["slot"]>>();
  for (const row of parent.segments) {
    if (row.slot) solved.add(row.slot);
    if (!isAlignedCrossSolved(row.stateAfter).solved || [...solved].some(slot => !isF2LSlotSolved(row.stateAfter,slot))) {
      throw new Error("Execution boundary differs from the verified CFOP phase.");
    }
  }
}

export function originalPlan(parent: CompleteCandidate): ExecutionPlan {
  return {parent, variant:false, id:"original/" + parent.id, moves:parent.moves, playback:parent.playback,
    segments:parent.segments.map(row => ({...row, direction:0}))};
}

export function directedPlan(parent: CompleteCandidate): ExecutionPlan | undefined {
  const frames = chooseFrames(parent);
  if (!frames) return;
  const moves: ExecutionMove[] = [];
  const playback = [parent.initialState];
  const segments: ExecutionSegment[] = [];
  let direction = 0;
  const append = (move: ExecutionMove) => {
    moves.push(move);
    playback.push(applyPhysical(playback[moves.length - 1], physicalMove(move).stickers));
  };
  const last = parent.segments.findLastIndex(row => row.moves.length > 0);
  verifySlotBoundaries(parent);
  for (const [index,row] of parent.segments.entries()) {
    const start = moves.length;
    const next = index > last ? 0 : frames[index];
    const rotate = yaw[(next - direction + 4) % 4];
    if (rotate) append(rotate);
    direction = next;
    for (const [offset, move] of row.moves.entries()) {
      append(conjugate(move, direction));
      if (playback.at(-1) !== oriented(parent.playback[row.start + offset + 1], direction)) {
        throw new Error("Turn differs from canonical replay.");
      }
    }
    if (playback.at(-1) !== oriented(row.stateAfter, direction)) {
      throw new Error("Execution boundary differs from the verified CFOP phase.");
    }
    if (index === last && direction) {
      append(yaw[4 - direction]!);
      direction = 0;
    }
    const intermediate = row.intermediate && {...row.intermediate,
      index:start + Number(Boolean(rotate)) + row.intermediate.index - row.start};
    segments.push({...row, start, end:moves.length, moves:moves.slice(start), direction, intermediate,
      stateBefore:playback[start], stateAfter:playback.at(-1)!});
  }
  const independent = replayExecution(parent.initialState, moves);
  if (independent.playback.some((state,index) => state !== playback[index]) || playback.at(-1) !== parent.finalState) {
    throw new Error("Independent execution replay or frame restoration failed.");
  }
  return {parent, variant:true, id:"directed/" + parent.id, moves, playback, segments};
}
