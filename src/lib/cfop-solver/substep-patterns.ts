import { CORNER_POSITIONS, EDGE_POSITIONS, ALL_F2L_SLOTS, type F2LSlot } from "./detection";
import { NORMALIZED_PERMUTATIONS, SEARCH_MOVES } from "./substep-frame";
import type { SearchStage } from "./substep-types";
import { invertExecutionMove } from "../cube/executionNotation";
import { orientedCoordinates, patternTable, permutations } from "../goal-search/patterns";
import type { Pattern, SearchControl } from "../goal-search/ida";

const CROSS = [8, 9, 10, 11];
const U_EDGES = [0, 1, 2, 3];
const U_CORNERS = [12, 13, 14, 15];

function pairIndices(slot: F2LSlot) {
  const index = ALL_F2L_SLOTS.indexOf(slot);
  return [4 + index, 16 + index];
}

const coordinates = new Map<string, ReturnType<typeof orientedCoordinates>>();

/** Max of distances to relaxed subsets of oriented pieces. */
export function* goalPatterns(
  state: string, stage: SearchStage, slots: readonly F2LSlot[], moveCount: number, control: SearchControl,
): Generator<void, Pattern[] | null> {
  const alphabet = SEARCH_MOVES.slice(0, moveCount);
  const inverse = alphabet.map(move => alphabet.findIndex(token => token === invertExecutionMove(move)));
  const alphabetKey = JSON.stringify(alphabet);
  let notation = coordinates.get(alphabetKey);
  if (!notation) {
    notation = orientedCoordinates(EDGE_POSITIONS, CORNER_POSITIONS, NORMALIZED_PERMUTATIONS.slice(0, moveCount));
    coordinates.set(alphabetKey, notation);
  }
  const initial = notation.locate(state);
  const pairs = slots.map(pairIndices);
  const groups = [CROSS, pairs.map(pair => pair[0]), pairs.map(pair => pair[1])];
  if (stage === "f2l") {
    slots.forEach((slot, i) => {
      const index = ALL_F2L_SLOTS.indexOf(slot);
      groups.push([...pairs[i], CROSS[index], CROSS[(index + 1) % CROSS.length]]);
    });
  } else groups.push(U_EDGES, U_CORNERS);

  const patterns: Pattern[] = [];
  for (const ids of groups) {
    const unordered = stage === "oll" && (ids === U_EDGES || ids === U_CORNERS);
    const group = notation.group(ids, unordered ? permutations(ids) : [ids]);
    const key = JSON.stringify(["center-normalized-v1", "outer-equivalent-v1", "unit-htm-v1", alphabet, ids, unordered]);
    const table = yield* patternTable(key, group, inverse, control);
    if (!table) return null;
    patterns.push({ ...table, start: group.start(initial) });
  }
  return patterns;
}
