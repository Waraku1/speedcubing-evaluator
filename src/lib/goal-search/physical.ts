import Cube from "cubejs";
import { assertPhysicallySolvableCubeFaceletsV1 } from "../cube/cubeFaceletValidationV1";
import { CUBE_FACES, toCubeJsMove, type CubeFace, type ExecutionMove } from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";

// Cube.js and Kociemba orientation ordering. The first facelet defines the edge reference.
export const EDGES = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]] as const;
export const CORNERS = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]] as const;
export const CENTERS = [4, 13, 22, 31, 40, 49] as const;
export const centerKey = (state: string) => CENTERS.map(index => state[index]).join("");
const rotations = ["", "x", "x'", "x2", "z", "z'"].flatMap(tilt =>
  ["", "y", "y'", "y2"].map(yaw => [tilt, yaw].filter(Boolean).join(" ")))
  .map(notation => ({ notation, centers: centerKey(new Cube().move(notation).asString()) }));

export type InputBasis = "canonical" | "spatial";
export const PHYSICAL_COORDINATE = "fixed-spatial-v1";
export const PHYSICAL_PERMUTATION = "cubejs-physical-v1";

export function assertFixedFacelets(facelets: unknown): asserts facelets is string {
  if (typeof facelets !== "string" || !/^[URFDLB]{54}$/.test(facelets) ||
      CUBE_FACES.some(color => [...facelets].filter(token => token === color).length !== 9)) {
    throw new Error("Expected 54 facelets with nine of each URFDLB color.");
  }
  if (!rotations.some(rotation => rotation.centers === centerKey(facelets))) {
    throw new Error("Centers do not form a physical cube orientation.");
  }
  // Validate the raw permutation of stickers on an upright copy. Cube.js facelet
  // decoding can lose malformed cubies, so rotate with sticker permutations first.
  const centers = centerKey(facelets);
  const upright = rotations.find(rotation => [...rotation.centers].map(face => centers[CUBE_FACES.indexOf(face as CubeFace)]).join("") === "URFDLB")!;
  const normalized = applyNotation(facelets, upright.notation);
  assertPhysicallySolvableCubeFaceletsV1(normalized);
  if (Cube.fromString(normalized).asString() !== normalized) throw new Error("Invalid cubie color ordering.");
}

export function fixedFrame(down: CubeFace, front: CubeFace) {
  const target = rotations.find(rotation => rotation.centers[3] === down && rotation.centers[2] === front);
  if (!target) throw new Error("Choose adjacent target D and F colors.");
  const colors = Object.fromEntries(CUBE_FACES.map((face, index) => [face, target.centers[index]])) as Record<CubeFace, CubeFace>;
  return { down, front, colors, setup: target.notation };
}

export function selectFixedFrame(facelets: string, down: CubeFace, front: CubeFace, basis: InputBasis) {
  if (basis !== "canonical" && basis !== "spatial") throw new Error("Unknown input coordinate basis.");
  assertFixedFacelets(facelets);
  const { setup, ...frame } = fixedFrame(down, front);
  const spatial = basis === "canonical" ? applyNotation(facelets, setup) : facelets;
  const inverse = Object.fromEntries(CUBE_FACES.map(face => [frame.colors[face], face]));
  return { state: Array.from(spatial, color => inverse[color]).join(""), frame };
}

export function absoluteColors(state: string, colors: Record<CubeFace, CubeFace>) {
  return Array.from(state, face => colors[face as CubeFace]).join("");
}

const moves = new Map<ExecutionMove, ReturnType<typeof buildMove>>();

function buildMove(move: ExecutionMove) {
  const cubies = new Cube().move(toCubeJsMove(move)).toJSON();
  const stickers = new Uint8Array(54);
  CENTERS.forEach((sticker, pos) => { stickers[sticker] = CENTERS[cubies.center[pos]]; });
  EDGES.forEach((piece, pos) => piece.forEach((sticker, index) => {
    stickers[sticker] = EDGES[cubies.ep[pos]][(index + 2 - cubies.eo[pos]) % 2];
  }));
  CORNERS.forEach((piece, pos) => piece.forEach((sticker, index) => {
    stickers[sticker] = CORNERS[cubies.cp[pos]][(index + 3 - cubies.co[pos]) % 3];
  }));
  return { cubies, stickers };
}

export function physicalMove(move: ExecutionMove) {
  let result = moves.get(move);
  if (!result) { result = buildMove(move); moves.set(move, result); }
  return result;
}

export function applyPhysical(state: string, permutation: Uint8Array) {
  return Array.from(permutation, index => state[index]).join("");
}

function applyNotation(state: string, notation: string): string {
  if (!notation) return state;
  return notation.split(" ").reduce((current, token) => applyPhysical(current, physicalMove(token as ExecutionMove).stickers), state);
}

export function orientationCode(values: readonly number[], radix: number) {
  let code = 0;
  for (let i = values.length - 2; i >= 0; i--) code = code * radix + values[i];
  return code;
}

export function edgeOrientation(state: string) {
  return orientationCode(Cube.fromString(state).toJSON().eo, 2);
}

export const solvedStickers = (state: string, pieces: readonly (readonly number[])[]) =>
  pieces.every(piece => piece.every(index => state[index] === SOLVED_STATE[index]));
