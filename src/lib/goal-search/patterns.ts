import { SOLVED_STATE } from "../cube/moves";
import { checkpoints, type Pattern, type SearchControl } from "./ida";

type Piece = readonly number[];
export type PieceGroup = readonly Piece[];

export function orientedCoordinates(edges: PieceGroup, corners: PieceGroup, permutations: readonly Uint8Array[]) {
  const pieces = [...edges, ...corners];
  const stickers = [edges.flat(), corners.flat()];
  const colors = pieces.map(piece => piece.map(sticker => SOLVED_STATE[sticker]));
  const transitions = stickers.map(group => permutations.map(permutation =>
    Uint8Array.from(group, sticker => group.indexOf(permutation.indexOf(sticker)))));
  function locate(state: string) {
    const coordinates = new Array<number>(pieces.length);
    for (const piece of pieces) {
      const found = piece.map(sticker => state[sticker]);
      const id = colors.findIndex(candidate => candidate.length === found.length && candidate.every(color => found.includes(color)));
      coordinates[id] = stickers[piece.length - 2].indexOf(piece[found.indexOf(colors[id][0])]);
    }
    return coordinates;
  }
  const solved = locate(SOLVED_STATE);
  function group(ids: readonly number[], targets: readonly (readonly number[])[] = [ids]) {
    const transitionsByMove = permutations.map((_, move) => {
      const digits = ids.map(id => transitions[Number(id >= edges.length)][move]);
      // Table the low pair and (when useful) the high pair. This keeps
      // the BFS hot loop down to two small lookups and one radix split.
      const pairs = (index: number) => Uint16Array.from({ length: 576 }, (_, coord) =>
        digits[index][coord % 24] + 24 * digits[index + 1][Math.floor(coord / 24)]);
      const low = digits.length === 1 ? digits[0] : pairs(0);
      const high = digits.length === 4 ? pairs(2) : digits[2];
      return high ? (coord: number) => low[coord % 576] + 576 * high[Math.floor(coord / 576)]
        : (coord: number) => low[coord];
    });
    const pack = (coordinates: readonly number[], order: readonly number[]) =>
      order.reduceRight((key, id) => key * 24 + coordinates[id], 0);
    return {
      size: 24 ** ids.length, targets: targets.map(order => pack(solved, order)),
      next: (value: number, move: number) => transitionsByMove[move](value),
      start: (coordinates: readonly number[]) => pack(coordinates, ids),
    };
  }
  return { locate, group };
}

export type Coordinate = {
  size: number;
  targets: readonly number[];
  next: Pattern["next"];
};

const cache = new Map<string, Pick<Pattern, "distance" | "next">>();

export function* patternTable(key: string, coordinate: Coordinate, inverseMoves: readonly number[], control: SearchControl):
  Generator<void, Pick<Pattern, "distance" | "next"> | null> {
  const fullKey = JSON.stringify([key, coordinate.size, coordinate.targets, inverseMoves]);
  const cached = cache.get(fullKey);
  if (cached) return cached;
  if (control.pause()) return null;
  const { size, targets, next } = coordinate;
  const distance = new Uint8Array(size).fill(255);
  const queue = new Uint32Array(size);
  let tail = 0;
  for (const target of targets) {
    if (distance[target] === 0) continue;
    distance[target] = 0;
    queue[tail++] = target;
  }
  const check = checkpoints(control);
  for (let head = 0; head < tail; head++) {
    if ((head & 255) === 0 && (yield* check())) return null;
    const parent = queue[head];
    const depth = distance[parent] + 1;
    for (const inverse of inverseMoves) {
      const child = next(parent, inverse);
      if (distance[child] !== 255) continue;
      distance[child] = depth;
      queue[tail++] = child;
    }
  }
  if (control.pause()) return null;
  const table = { distance, next };
  cache.set(fullKey, table);
  return table;
}

export function permutations<T>(values: readonly T[]): T[][] {
  if (values.length <= 1) return [[...values]];
  return values.flatMap((value, index) =>
    permutations(values.filter((_, i) => index !== i)).map(rest => [value, ...rest]));
}
