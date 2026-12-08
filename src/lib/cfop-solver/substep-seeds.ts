import { applyMoves, invertMoves, type Move } from "../cube/moves";
import { isAlignedCrossSolved, isF2LSlotSolved, type F2LSlot } from "./detection";
import { planF2LSlotMoves } from "./substep-f2l-seed";
import { registeredOLLMacros, registeredPLLMacros, solveOLL, solvePLL } from "./oll-pll";
import { applyNormalizedMove, normalizedPath, SEARCH_MOVES } from "./substep-frame";
import type { NormalizedMove } from "../cube/executionNotation";
import type { SubstepRequest } from "./substep-types";

const U_SETUPS: readonly Move[][] = [[], ["U"], ["U'"], ["U2"]];
const SIDE_FACES = ["F", "R", "B", "L"];
const SLICE_LL = [
  "M2 U M2 U2 M2 U M2",
  "M2 U M2 U M' U2 M2 U2 M' U2",
  "M2 U M U2 M' U M2",
  "M2 U' M U2 M' U' M2",
  "M' U2 M U2",
  "M U M' U2 M U M'",
  "M' U M' U M' U2 M U M U M U2",
];

function yaw<T extends NormalizedMove>(sequence: readonly T[], turns: number): T[] {
  return sequence.map(move => {
    const side = SIDE_FACES.indexOf(move[0]);
    return side < 0 ? move : `${SIDE_FACES[(side + turns) % 4]}${move.slice(1)}` as T;
  });
}

const indices = (moves: readonly NormalizedMove[]) => moves.map(move => SEARCH_MOVES.indexOf(move));

export function offerSeeds(
  state: string, request: SubstepRequest, slots: readonly F2LSlot[],
  offer: (moves: number[]) => void, expired: () => boolean,
) {
  const { stage, slot, slices } = request;
  if (stage === "f2l") {
    const prefixes: Move[][] = U_SETUPS.map(moves => [...moves]);
    for (const side of SIDE_FACES) {
      for (const suffix of ["", "'"]) {
        const lift = `${side}${suffix}` as Move;
        const [drop] = invertMoves([lift]);
        for (const top of ["U", "U'", "U2"] as const) prefixes.push([lift, top, drop]);
      }
    }
    for (const prefix of prefixes) {
      if (expired()) break;
      const next = applyMoves(state, prefix);
      if (!isAlignedCrossSolved(next).solved ||
          slots.some(protectedSlot => protectedSlot !== slot && !isF2LSlotSolved(next, protectedSlot))) continue;
      offer(indices([...prefix, ...planF2LSlotMoves(next, slot)]));
    }
    return;
  }

  if (slices) {
    for (const alg of SLICE_LL) {
      for (const setup of U_SETUPS) {
        for (const end of stage === "pll" ? U_SETUPS : [[]]) {
          offer(normalizedPath(state, [...setup, alg, ...end].join(" ")));
        }
      }
    }
  }

  const solve = stage === "oll" ? solveOLL : solvePLL;
  offer(indices(solve(state).moves));
  const macros = stage === "oll" ? registeredOLLMacros : registeredPLLMacros;
  for (const macro of macros) {
    for (const original of [macro.moves, invertMoves(macro.moves)]) {
      for (let turn = 0; turn < 4; turn++) {
        const moves = yaw(original, turn);
        for (const setup of U_SETUPS) {
          if (expired()) return;
          const path = indices([...setup, ...moves]);
          const next = path.reduce(applyNormalizedMove, state);
          if (stage === "oll") {
            offer(path);
          } else {
            for (const end of U_SETUPS) offer([...path, ...indices(end)]);
          }
          // A second macro supplies alternatives for cases with few direct hits.
          // Keep the seed portfolio short so the unrestricted search gets time.
          if (turn === 0 && setup.length === 0 && original === macro.moves) {
            offer([...path, ...indices(solve(next).moves)]);
          }
        }
      }
    }
  }
}
