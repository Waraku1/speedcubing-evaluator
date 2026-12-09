import Cube from "cubejs";
import { applyMoves, type Move } from "../cube/moves";
import { assertPhysicallySolvableCubeFaceletsV1 } from "../cube/cubeFaceletValidationV1";
import {
  CUBE_FACES, OPPOSITE, isRotationMove, isWideMove, isSliceMove, parseExecutionAlgorithm, toCubeJsMove,
  type CubeFace, type ExecutionMove, type NormalizedMove, type RotationMove,
} from "../cube/executionNotation";

const CENTERS = [4, 13, 22, 31, 40, 49];
export const STICKER_LABELS = Array.from({ length: 54 }, (_, index) => String.fromCharCode(65 + index)).join("");

export const SEARCH_MOVES: readonly NormalizedMove[] =
  ["U", "D", "R", "L", "F", "B", "M", "E", "S"].flatMap(
    face => [face, face + "'", face + "2"] as NormalizedMove[],
  );

function outerEquivalent(move: NormalizedMove): Move[] {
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

function physicalMove(move: NormalizedMove, frame: string): NormalizedMove {
  const axis = move[0];
  const reference = axis === "M" ? "L" : axis === "E" ? "D" : axis === "S" ? "F" : axis;
  const face = CUBE_FACES[frame.indexOf(reference)];
  const slice = SLICE_DIRECTION[face];
  const [symbol, direction] = axis === reference ? [face, ""] : slice;
  const suffix = move.endsWith("2") ? "2" : move.endsWith("'") === (direction === "'") ? "" : "'";
  return `${symbol}${suffix}` as NormalizedMove;
}

type ExecutionVariant = { wideAt: number } | { rotateBefore: number; rotation: RotationMove };

function replay(initial: string, length: number, actionAt: (index: number, state: string) => ExecutionMove) {
  const cube = Cube.fromString(initial);
  const moves: ExecutionMove[] = [];
  const playback = [initial];
  for (let index = 0; index < length; index++) {
    const move = actionAt(index, playback[index]);
    moves.push(move);
    playback.push(cube.move(toCubeJsMove(move)).asString());
  }
  // Reorient by the centers only. Piece permutation and orientation still
  // matter in this final state, even if the physical cube was rotated.
  return { moves, playback, finalState: cube.move(cube.upright()).asString() };
}

/** Emit each turn relative to the current physical centers. */
export function replayNormalized(initial: string, path: readonly number[], variant?: ExecutionVariant) {
  const rotation = variant && "rotateBefore" in variant ? variant : undefined;
  return replay(initial, path.length + Number(rotation !== undefined), (index, state) => {
    if (rotation && index === rotation.rotateBefore) return rotation.rotation;
    const step = rotation && index > rotation.rotateBefore ? index - 1 : index;
    const move = physicalMove(SEARCH_MOVES[path[step]], centerKey(state));
    if (!variant || !("wideAt" in variant) || variant.wideAt !== step) return move;
    if (isSliceMove(move)) throw new Error("A wide turn can replace only an outer turn.");
    const opposite = OPPOSITE[move[0] as CubeFace];
    return `${opposite}w${move.slice(1)}` as ExecutionMove;
  });
}

/** Replay stored physical tokens verbatim, including frame-changing actions. */
export function replayExecution(initial: string, moves: readonly ExecutionMove[]) {
  return replay(initial, moves.length, index => moves[index]);
}

/** Recover the canonical-color input net for the next normalized CFOP stage. */
export function canonicalPlaybackInput(state: string, colors: Readonly<Record<CubeFace, CubeFace>>) {
  const cube = Cube.fromString(Array.from(state, face => colors[face as CubeFace]).join(""));
  return cube.move(cube.upright()).asString();
}

/** Final normalized U turn as executed, skipping any final whole-cube reorientation. */
export function finalAuf({ moves, playback }: ReturnType<typeof replayExecution>) {
  for (let index = moves.length - 1; index >= 0; index--) {
    const move = moves[index];
    if (isRotationMove(move)) continue;
    if (isSliceMove(move)) return null;
    const physicalFace = move[0] as CubeFace;
    const centerFace = isWideMove(move) ? OPPOSITE[physicalFace] : physicalFace;
    return centerKey(playback[index])[CUBE_FACES.indexOf(centerFace)] === "U" ? move : null;
  }
  return null;
}

/** Convert a physical outer/slice seed to the coordinate system used by the search. */
export function normalizedPath(initial: string, algorithm: string): number[] {
  const cube = Cube.fromString(initial);
  return parseExecutionAlgorithm(algorithm).map(token => {
    const frame = centerKey(cube.asString());
    const index = SEARCH_MOVES.findIndex(move => physicalMove(move, frame) === token);
    if (index < 0) throw new Error(`Unsupported seed move ${token}`);
    cube.move(toCubeJsMove(token));
    return index;
  });
}
