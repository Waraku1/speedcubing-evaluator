import { applyMoves, SOLVED_STATE } from "@/lib/cube/moves";
import { isAlignedCrossSolved, isF2LSolved, isOLLSolved } from "@/lib/cfop-solver/detection";
import { parseCFOPResponseV1, serializeCFOPRequestV1 } from "@/lib/ui/cfopCube";
import type { MoveV1 } from "@/types/solver-v1";

const PHASES = ["cross", "f2l", "oll", "pll"] as const;
export type WorkbenchGoal = (typeof PHASES)[number];
export type WorkbenchMode = "complete" | "partial";

type Step = {
  phase: WorkbenchGoal;
  label: string;
  moves: readonly MoveV1[];
  htm: number;
  stateAfter: string;
};

export async function loadCFOPPlayback(
  facelets: string,
  mode: WorkbenchMode,
  partialGoal: WorkbenchGoal,
  signal: AbortSignal,
) {
  const goal = mode === "complete" ? "pll" : partialGoal;
  const cross = isAlignedCrossSolved(facelets).solved;
  const f2l = cross && isF2LSolved(facelets).solved;
  const reached = { cross, f2l, oll: f2l && isOLLSolved(facelets), pll: facelets === SOLVED_STATE };
  const steps: Step[] = [];
  const phases: Step[] = [];
  let state = facelets;

  if (!reached[goal]) {
    const response = await fetch("/api/cfop", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(serializeCFOPRequestV1(facelets)),
      signal,
    });
    const { result } = parseCFOPResponseV1(await response.json(), response.ok);

    for (const phase of PHASES.slice(0, PHASES.indexOf(goal) + 1)) {
      const { moves, htm } = result.phases[phase];
      const stateAfter = applyMoves(state, [...moves]);
      const row = { phase, label: phase.toUpperCase(), moves, htm, stateAfter };
      phases.push(row);
      if (phase === "f2l") {
        const { slots, solvedOrder } = result.phases.f2l;
        for (const slot of solvedOrder) {
          const entry = slots.find(item => item.slot === slot);
          if (!entry) throw new Error("Verified CFOP response is missing an F2L slot.");
          state = applyMoves(state, [...entry.moves]);
          steps.push({ phase, label: `F2L ${slot}`, moves: entry.moves, htm: entry.htm, stateAfter: state });
        }
        if (state !== stateAfter) throw new Error("F2L playback does not match the verified phase.");
      } else if (moves.length) {
        steps.push(row);
      }
      state = stateAfter;
    }
  }

  return {
    mode, goal, steps, phases,
    initialState: facelets,
    finalState: state,
    solved: state === SOLVED_STATE,
    alreadyReached: reached[goal],
    moves: phases.flatMap(phase => phase.moves),
  };
}

export type WorkbenchResult = Awaited<ReturnType<typeof loadCFOPPlayback>>;
