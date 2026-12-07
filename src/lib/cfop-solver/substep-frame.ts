import Cube from "cubejs";
import { applyMoves, type Move } from "../cube/moves";
import { assertPhysicallySolvableCubeFaceletsV1 } from "../cube/cubeFaceletValidationV1";
import { CUBE_FACES, type CubeFace, type SearchMove } from "./substep-types";

const CENTERS = [4, 13, 22, 31, 40, 49];
export const STICKER_LABELS = Array.from({ length: 54 }, (_, index) => String.fromCharCode(65 + index)).join("");

export const SEARCH_MOVES: readonly SearchMove[] =
  ["U", "D", "R", "L", "F", "B", "M", "E", "S"].flatMap(
    face => [face, face + "'", face + "2"] as SearchMove[],
  );

function outerEquivalent(move: SearchMove): Move[] {
  const suffix = move.slice(1);
  const inverse = suffix === "" ? "'" : suffix === "'" ? "" : "2";
  // Undo only the centre rotation: M = x' R L', E = y' U D', S = z F' B.
  switch (move[0]) {
    case "M": return [`R${suffix}`, `L${inverse}`] as Move[];
    case "E": return [`U${suffix}`, `D${inverse}`] as Move[];
    case "S": return [`F${inverse}`, `B${suffix}`] as Move[];
    default: return [move as Move];
  }
}

export const NORMALIZED_PERMUTATIONS = SEARCH_MOVES.map(move => {
  const labels = applyMoves(STICKER_LABELS, outerEquivalent(move));
  return Uint8Array.from(labels, label => STICKER_LABELS.indexOf(label));
});

export function applyNormalizedMove(state: string, index: number): string {
  return Array.from(NORMALIZED_PERMUTATIONS[index], source => state[source]).join("");
}

function centerKey(facelets: string): string {
  return CENTERS.map(index => facelets[index]).join("");
}

export function selectFrame(facelets: string, down: CubeFace, front: CubeFace) {
  assertPhysicallySolvableCubeFaceletsV1(facelets);
  const start = Cube.fromString(facelets);
  // These six setups put each possible centre on D. A y setup selects F.
  for (const tilt of ["", "x", "x'", "x2", "z", "z'"]) {
    for (const yaw of ["", "y", "y'", "y2"]) {
      const state = new Cube(start.toJSON()).move([tilt, yaw].filter(Boolean).join(" ")).asString();
      if (state[31] !== down || state[22] !== front) continue;
      const centers = centerKey(state);
      const frameColors = Object.fromEntries(CUBE_FACES.map((face, index) =>
        [face, centers[index]])) as Record<CubeFace, CubeFace>;
      return {
        state: Array.from(state, color => CUBE_FACES[centers.indexOf(color)]).join(""),
        frameColors,
      };
    }
  }
  throw new Error("D 面と F 面には隣り合うセンターを指定してください。");
}

const SLICE_DIRECTION: Record<string, readonly [string, string]> = {
  R: ["M", "'"], L: ["M", ""], U: ["E", "'"], D: ["E", ""], F: ["S", ""], B: ["S", "'"],
};

function physicalMove(move: SearchMove, frame: string): SearchMove {
  const axis = move[0];
  const reference = axis === "M" ? "L" : axis === "E" ? "D" : axis === "S" ? "F" : axis;
  const face = CUBE_FACES[frame.indexOf(reference)];
  const slice = SLICE_DIRECTION[face];
  const [symbol, direction] = axis === reference ? [face, ""] : slice;
  const suffix = move.endsWith("2") ? "2" : move.endsWith("'") === (direction === "'") ? "" : "'";
  return `${symbol}${suffix}` as SearchMove;
}

/** Emit physical notation and replay it with the independent movable-centre engine. */
export function replayNormalized(initial: string, path: readonly number[]) {
  const cube = Cube.fromString(initial);
  const moves: SearchMove[] = [];
  const playback = [initial];
  let state = initial;
  for (const index of path) {
    const move = physicalMove(SEARCH_MOVES[index], centerKey(state));
    moves.push(move);
    state = cube.move(move).asString();
    playback.push(state);
  }
  const normalized = new Cube(cube.toJSON());
  return { moves, playback, finalState: normalized.move(normalized.upright()).asString() };
}

/** Convert a physical seed to the coordinate system used by the search. */
export function normalizedPath(initial: string, algorithm: string): number[] {
  const cube = Cube.fromString(initial);
  return algorithm.trim().split(/\s+/).map(token => {
    const frame = centerKey(cube.asString());
    const index = SEARCH_MOVES.findIndex(move => physicalMove(move, frame) === token);
    if (index < 0) throw new Error(`Unsupported seed move ${token}`);
    cube.move(token);
    return index;
  });
}
