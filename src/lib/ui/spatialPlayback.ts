import { CUBE_FACES, parseExecutionMove, type CubeFace, type ExecutionMove } from "../cube/executionNotation";
import { physicalMove } from "../goal-search/physical";

type Vector = readonly [number, number, number];
type Axis = 0 | 1 | 2;

export const stickerColors: Readonly<Record<CubeFace, string>> = {
  U: "#ffffff", R: "#c83e3e", F: "#2f855a", D: "#f2c94c", L: "#dd7a16", B: "#2b6cb0",
};

const normals = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] } as const;
const onFace: Record<CubeFace, (x: number, y: number) => Vector> = {
  U: (x, y) => [x, 1, y], R: (x, y) => [1, -y, -x], F: (x, y) => [x, -y, 1],
  D: (x, y) => [x, -1, -y], L: (x, y) => [-1, -y, x], B: (x, y) => [-x, -y, -1],
};

export const stickerGeometry = CUBE_FACES.flatMap(face => Array.from({ length: 9 }, (_, index) => ({
  face, point: onFace[face](index % 3 - 1, Math.floor(index / 3) - 1), normal: normals[face],
})));

const axes: Record<string, Axis> = { R: 0, L: 0, M: 0, x: 0, U: 1, D: 1, E: 1, y: 1, F: 2, B: 2, S: 2, z: 2 };
const positive = new Set(["R", "U", "F"]);
function rotated(point: Vector, axis: Axis, direction: number): Vector {
  const [x, y, z] = point;
  if (direction === 2) return axis === 0 ? [x, -y, -z] : axis === 1 ? [-x, y, -z] : [-x, -y, z];
  return axis === 0 ? [x, -z * direction, y * direction]
    : axis === 1 ? [z * direction, y, -x * direction] : [-y * direction, x * direction, z];
}
function same(a: Vector, b: Vector) {
  return a.every((value, index) => value === b[index]);
}

type Turn = { axis: Axis; moving: boolean[]; degrees: number };
const turns = new Map<ExecutionMove, Turn | null>();
function describeTurn(move: ExecutionMove): Turn | null {
  const axis = axes[move[0]];
  const layer = positive.has(move[0]) ? 1 : -1;
  const moving = stickerGeometry.map(({point}) => /[xyz]/.test(move[0]) ||
    (/[MES]/.test(move[0]) ? point[axis] === 0 : point[axis] === layer || (move[1] === "w" && point[axis] === 0)));
  const permutation = physicalMove(move).stickers;
  const directions = move.endsWith("2") ? [2] : [1, -1];
  const sign = directions.find(direction => permutation.every((source, destination) => {
    const a = stickerGeometry[source];
    const b = stickerGeometry[destination];
    return moving[source]
      ? same(rotated(a.point, axis, direction), b.point) && same(rotated(a.normal, axis, direction), b.normal)
      : source === destination;
  }));
  if (sign === undefined) return null;
  const baseSign = sign === 2 ? spatialTurn(parseExecutionMove(move.slice(0, -1)))?.degrees : undefined;
  return { axis, moving, degrees: baseSign ? baseSign * 2 : sign * (axis === 1 ? 90 : -90) };
}

export function spatialTurn(move: ExecutionMove) {
  if (!turns.has(move)) turns.set(move, describeTurn(move));
  return turns.get(move) ?? null;
}

export function coloredStickers(state: string, frame?: Readonly<Record<CubeFace, CubeFace>>) {
  return stickerGeometry.map((geometry, index) => {
    const token = state[index] as CubeFace;
    return { ...geometry, token: frame?.[token] ?? token };
  });
}

export function adjacentFaceCenters(face: CubeFace) {
  const center = onFace[face](0,0);
  function neighbor(x: number, y: number) {
    const edge = onFace[face](x,y);
    return CUBE_FACES.find(next => normals[next].every((value,index) => value === edge[index] - center[index]))!;
  }
  return {top:neighbor(0,-1), right:neighbor(1,0), bottom:neighbor(0,1), left:neighbor(-1,0)};
}
