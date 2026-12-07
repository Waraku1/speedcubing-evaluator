import { CORNER_POSITIONS, EDGE_POSITIONS, ALL_F2L_SLOTS, type F2LSlot } from "./detection";
import { SOLVED_STATE } from "../cube/moves";
import { NORMALIZED_PERMUTATIONS } from "./substep-frame";
import type { SearchStage } from "./substep-types";

const RADIX = 24;
const PAIR_SIZE = RADIX * RADIX;
const PIECES = [...EDGE_POSITIONS, ...CORNER_POSITIONS];
const STICKERS = [EDGE_POSITIONS.flat(), CORNER_POSITIONS.flat()];
const CROSS = [8, 9, 10, 11];
const U_EDGES = [0, 1, 2, 3];
const U_CORNERS = [12, 13, 14, 15];

function pairIndices(slot: F2LSlot) {
  const index = ALL_F2L_SLOTS.indexOf(slot);
  return [4 + index, 16 + index];
}

const pieceColors = PIECES.map(piece => piece.map(index => SOLVED_STATE[index]));
const single = STICKERS.map(stickers => NORMALIZED_PERMUTATIONS.map(perm =>
  Uint8Array.from(stickers, index => stickers.indexOf(perm.indexOf(index)))));
const pairs = single.flatMap(left => single.map(right => left.map((move, index) =>
  Uint16Array.from({ length: PAIR_SIZE }, (_, coord) =>
    move[coord % RADIX] + RADIX * right[index][Math.floor(coord / RADIX)]))));

function locateStickers(state: string): number[] {
  const result = new Array<number>(PIECES.length);
  for (const piece of PIECES) {
    const colors = piece.map(index => state[index]);
    const id = pieceColors.findIndex(candidate =>
      candidate.length === colors.length && candidate.every(color => colors.includes(color)));
    const stickers = STICKERS[piece.length - 2];
    result[id] = stickers.indexOf(piece[colors.indexOf(pieceColors[id][0])]);
  }
  return result;
}

const solved = locateStickers(SOLVED_STATE);

function pack(coords: number[]) {
  return coords.reduceRight((key, coord) => key * RADIX + coord, 0);
}

function permutations(values: number[]): number[][] {
  if (values.length <= 1) return [values];
  return values.flatMap((value, index) =>
    permutations(values.filter((_, i) => index !== i)).map(rest => [value, ...rest]));
}

type Pattern = {
  distance: Uint8Array;
  next: (value: number, move: number) => number;
  start: number;
};

const tables = new Map<string, Omit<Pattern, "start">>();

function pattern(ids: number[], initial: number[], moveCount: number, unordered = false): Pattern {
  const key = `${moveCount}/${ids.join(",")}/${unordered}`;
  let table = tables.get(key);
  if (!table) {
    const kinds = ids.map(id => Number(id >= EDGE_POSITIONS.length));
    const lo = ids.length === 1 ? single[kinds[0]] : pairs[2 * kinds[0] + kinds[1]];
    const hi = ids.length === 4 ? pairs[2 * kinds[2] + kinds[3]] : single[kinds[2]];
    const next = ids.length <= 2
      ? (value: number, move: number) => lo[move][value]
      : (value: number, move: number) =>
        lo[move][value % PAIR_SIZE] + PAIR_SIZE * hi[move][Math.floor(value / PAIR_SIZE)];
    const distance = new Uint8Array(RADIX ** ids.length).fill(255);
    const queue = new Uint32Array(distance.length);
    const root = ids.map(id => solved[id]);
    let tail = 0;
    for (const goal of unordered ? permutations(root) : [root]) {
      const coord = pack(goal);
      distance[coord] = 0;
      queue[tail++] = coord;
    }
    for (let head = 0; head < tail; head++) {
      const parent = queue[head];
      const depth = distance[parent] + 1;
      for (let move = 0; move < moveCount; move++) {
        const child = next(parent, move);
        if (distance[child] !== 255) continue;
        distance[child] = depth;
        queue[tail++] = child;
      }
    }
    table = { distance, next };
    tables.set(key, table);
  }
  return { ...table, start: pack(ids.map(id => initial[id])) };
}

/** Each distance relaxes the goal to a subset of oriented pieces. Taking
 * the maximum is admissible since one move can advance several patterns. */
export function goalPatterns(
  state: string, stage: SearchStage, slots: readonly F2LSlot[], moveCount: number,
) {
  const initial = locateStickers(state);
  const middle = slots.map(slot => pairIndices(slot)[0]);
  const bottom = slots.map(slot => pairIndices(slot)[1]);
  const patterns = [
    pattern(CROSS, initial, moveCount),
    pattern(middle, initial, moveCount),
    pattern(bottom, initial, moveCount),
  ];
  if (stage === "f2l") {
    for (const slot of slots) {
      const index = ALL_F2L_SLOTS.indexOf(slot);
      patterns.push(pattern([...pairIndices(slot), CROSS[index], CROSS[(index + 1) % CROSS.length]], initial, moveCount));
    }
  } else {
    patterns.push(pattern(U_EDGES, initial, moveCount, stage === "oll"));
    patterns.push(pattern(U_CORNERS, initial, moveCount, stage === "oll"));
  }
  return patterns;
}
