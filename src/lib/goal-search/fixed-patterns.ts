import Cube, { type CubeJSON } from "cubejs";
import { invertExecutionMove, type ExecutionMove } from "../cube/executionNotation";
import type { Pattern, SearchControl } from "./ida";
import { CORNERS, EDGES, orientationCode, PHYSICAL_PERMUTATION, physicalMove } from "./physical";
import { orientedCoordinates, patternTable, permutations } from "./patterns";
import type { PreparedGoal } from "./registry";

function decode(code: number, radix: number, length: number) {
  const values = Array.from({ length: length - 1 }, () => {
    const value = code % radix;
    code = Math.floor(code / radix);
    return value;
  });
  return [...values, (radix - (values.reduce((sum, value) => sum + value, 0) % radix)) % radix];
}

function orientationTransitions(radix: number, length: number, moves: readonly CubeJSON[], getPerm: (move: CubeJSON) => number[],
  getTwists: (move: CubeJSON) => number[]) {
  const size = radix ** (length - 1);
  const orientations = Array.from({ length: size }, (_, code) => decode(code, radix, length));
  return moves.map(move => Uint16Array.from(orientations, values => orientationCode(
    getPerm(move).map((source, at) => (values[source] + getTwists(move)[at]) % radix), radix)));
}

const free = [0, 1, 2, 3, 5, 7];
const identity = [0, 1, 2, 3, 4, 5];
function lseCoordinate(alphabet: readonly ExecutionMove[], moves: readonly CubeJSON[], initial: CubeJSON) {
  // Include only the six unsolved edge positions. Four phases each for
  // corners and centers are represented explicitly. Reverse BFS visits
  // only states connected to solved; the Cartesian product includes holes.
  const arrangements = permutations(identity);
  const ranks = new Map(arrangements.map((arrangement, index) => [arrangement.join(""), index]));
  const phases = (family: "U" | "M") => [new Cube().toJSON(),
    ...["", "2", "'"].map(suffix => physicalMove((family + suffix) as ExecutionMove).cubies)];
  const upper = phases("U").map(cube => cube.cp.join(""));
  const centers = phases("M").map(cube => cube.center.join(""));
  const permutationsByMove = moves.map(move => Uint16Array.from(arrangements, values =>
    ranks.get(free.map(position => values[free.indexOf(move.ep[position])]).join(""))!));
  const flipsByMove = orientationTransitions(2, 6, moves,
    move => free.map(position => free.indexOf(move.ep[position])),
    move => free.map(position => move.eo[position]));
  const cornerByMove = alphabet.map(move => move[0] === "U" ? (move.endsWith("2") ? 2 : move.endsWith("'") ? 3 : 1) : 0);
  const centerByMove = alphabet.map(move => move[0] === "M" ? (move.endsWith("2") ? 2 : move.endsWith("'") ? 3 : 1) : 0);
  const pack = (permutation: number, flips: number, corners: number, center: number) =>
    ((permutation * 32 + flips) * 4 + corners) * 4 + center;
  const perm = ranks.get(free.map(position => free.indexOf(initial.ep[position])).join(""));
  const corners = upper.indexOf(initial.cp.join(""));
  const center = centers.indexOf(initial.center.join(""));
  if (perm === undefined || corners < 0 || center < 0) throw new Error("Invalid LSE coordinates.");
  return {
    size: 720 * 32 * 16, targets: [0],
    start: pack(perm, orientationCode(free.map(position => initial.eo[position]), 2), corners, center),
    next: (coord: number, move: number) => pack(permutationsByMove[move][coord >> 9],
      flipsByMove[move][(coord >> 4) & 31], ((coord >> 2) + cornerByMove[move]) & 3, (coord + centerByMove[move]) & 3),
  };
}

const contexts = new Map<string, ReturnType<typeof orientedCoordinates>>();
export function* fixedPatterns(goal: PreparedGoal, control: SearchControl): Generator<void, Pattern[] | null> {
  const { descriptor: { allowed, coordinate, cost }, state, patterns } = goal;
  const inverse = allowed.map(move => allowed.indexOf(invertExecutionMove(move)));
  if (inverse.includes(-1)) throw new Error("The current search requires inverse-closed move alphabets.");
  const transitions = allowed.map(physicalMove);
  const moveData = transitions.map(transition => transition.cubies);
  const identity = [coordinate, PHYSICAL_PERMUTATION, cost, allowed];
  const contextKey = JSON.stringify(identity);
  let pieces = contexts.get(contextKey);
  if (!pieces) {
    pieces = orientedCoordinates(EDGES, CORNERS, transitions.map(transition => transition.stickers));
    contexts.set(contextKey, pieces);
  }
  const located = pieces.locate(state);
  const cubies = Cube.fromString(state).toJSON();
  const result: Pattern[] = [];
  for (const spec of patterns) {
    if (control.pause()) return null;
    let pattern;
    if (spec === "eo" || spec === "corner-orientation") {
      const edge = spec === "eo";
      const radix = edge ? 2 : 3;
      const length = edge ? 12 : 8;
      const byMove = orientationTransitions(radix, length, moveData,
        move => edge ? move.ep : move.cp, move => edge ? move.eo : move.co);
      pattern = { size: radix ** (length - 1), targets: [0], start: orientationCode(edge ? cubies.eo : cubies.co, radix),
        next: (value: number, move: number) => byMove[move][value] };
    } else if (spec === "lse") {
      pattern = lseCoordinate(allowed, moveData, cubies);
    } else if (spec === "l-center") {
      pattern = { size: 6, targets: [4], start: cubies.center.indexOf(4),
        next: (value: number, move: number) => moveData[move].center.indexOf(value) };
    } else {
      const group = pieces.group(spec);
      pattern = { ...group, start: group.start(located) };
    }
    const table = yield* patternTable(JSON.stringify([...identity, spec]), pattern, inverse, control);
    if (!table) return null;
    result.push({ ...table, start: pattern.start });
  }
  return result;
}
