import { SOLVED_STATE } from "../cube/moves";
import { ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSolved, isF2LSlotSolved, isOLLSolved } from "./detection";
import { SEARCH_MOVES, selectFrame } from "./substep-frame";
import type { SubstepRequest } from "./substep-types";

/** Compatibility adapter for the existing CFOP worker request and metric. */
export function prepareCfopGoal(request: Pick<SubstepRequest, "facelets" | "down" | "front" | "stage" | "slot" | "slices">) {
  const { stage, slot, facelets, down, front } = request;
  if (stage !== "f2l" && stage !== "oll" && stage !== "pll") throw new Error("Unknown CFOP goal.");
  const { state, frameColors } = selectFrame(facelets, down, front);
  const slots = stage === "f2l" ? ALL_F2L_SLOTS.filter(candidate => candidate === slot || isF2LSlotSolved(state, candidate)) : ALL_F2L_SLOTS;
  if (stage === "f2l" && !isAlignedCrossSolved(state).solved) {
    throw new Error("選択した D 面でクロスを完成させ、側面の色をセンターにそろえてください。");
  }
  if (stage !== "f2l" && !isF2LSolved(state).solved) {
    throw new Error(`${stage.toUpperCase()} の探索前に、選択した D 面で F2L を完成させてください。`);
  }
  if (stage === "pll" && !isOLLSolved(state)) {
    throw new Error("PLL の探索前に、選択した U 面の向きを OLL でそろえてください。");
  }
  const alphabet = request.slices ? SEARCH_MOVES : SEARCH_MOVES.slice(0, 18);
  const meets = (next: string) => stage === "pll" ? next === SOLVED_STATE
    : stage === "oll" ? isF2LSolved(next).solved && isOLLSolved(next)
    : isAlignedCrossSolved(next).solved && slots.every(target => isF2LSlotSolved(next, target));
  const scope = JSON.stringify(["cfop", stage, 1, "center-normalized-v1", "unit-htm-v1",
    alphabet, state, down, front, frameColors, slots]);
  return { state, frameColors, slots, alphabet, meets, scope };
}
