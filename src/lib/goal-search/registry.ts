import { ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSolved, isF2LSlotSolved, type F2LSlot } from "../cfop-solver/detection";
import { replayExecution } from "../cfop-solver/substep-frame";
import { parseExecutionMove, type CubeFace, type ExecutionMove } from "../cube/executionNotation";
import { SOLVED_STATE } from "../cube/moves";
import { applyPhysical, centerKey, CORNERS, EDGES, edgeOrientation, PHYSICAL_COORDINATE, physicalMove, selectFixedFrame, solvedStickers, type InputBasis } from "./physical";

export const UNIT_COST = "unit-physical-htm-v1";
export const GOAL_VERSION = 1;
export type Method = "roux" | "zz";
export type GoalId = "first-block" | "second-block" | "cmll" | "lse" | "eo" | "eocross" | "zz-f2l" | "ocll" | "zz-pll";
export type GoalIdentity = { method: Method; id: GoalId; version: typeof GOAL_VERSION };
export type FixedInput = {
  goal: GoalIdentity; facelets: string; basis: InputBasis; down: CubeFace; front: CubeFace; slot: F2LSlot | null;
};

const alphabet = (...families: string[]) => families.flatMap(face => ["", "'", "2"].map(suffix => parseExecutionMove(face + suffix)));
const OUTER = alphabet("U", "D", "R", "L", "F", "B");
const EO_SAFE = [...alphabet("U", "D", "R", "L"), "F2", "B2"] as const;
const SECOND = alphabet("U", "R", "M", "Rw");
const LSE = alphabet("M", "U");
const RUL = alphabet("R", "U", "L");
const U = alphabet("U");
const corner = (index: number) => index + 12;
const leftEdges = [6, 9, 10], rightEdges = [4, 8, 11], cross = [4, 5, 6, 7];
const leftCorners = [5, 6].map(corner), rightCorners = [4, 7].map(corner);
const upperCorners = [0, 1, 2, 3].map(corner);
const upperEdges = [0, 1, 2, 3];
const middleEdges = [8, 9, 10, 11];
const sidePieces = (edges: number[], corners: number[], center: number) =>
  [...edges.map(index => EDGES[index]), ...corners.map(index => CORNERS[index - 12]), [center]];
const left = (state: string) => solvedStickers(state, sidePieces(leftEdges, leftCorners, 40));
const right = (state: string) => solvedStickers(state, sidePieces(rightEdges, rightCorners, 13));
const blocks = (state: string) => left(state) && right(state);
const upper = (state: string) => solvedStickers(state, CORNERS.slice(0, 4));
const eo = (state: string) => edgeOrientation(state) === 0;
const alignedCross = (state: string) => isAlignedCrossSolved(state).solved;
const f2l = (state: string) => alignedCross(state) && isF2LSolved(state).solved;
const upperOriented = (state: string) => CORNERS.slice(0, 4).every(([index]) => state[index] === "U");
const centerFixed = (state: string) => centerKey(state) === "URFDLB";
const uTargets = [SOLVED_STATE, ...U.map(move => applyPhysical(SOLVED_STATE, physicalMove(move).stickers))];
export const mCenters = [centerKey(SOLVED_STATE), ...alphabet("M").map(move => centerKey(applyPhysical(SOLVED_STATE, physicalMove(move).stickers)))];
const alignedCorners = (state: string) => uTargets.some(target =>
  CORNERS.every(piece => piece.every(index => target[index] === state[index])));
const mPhase = (state: string) => mCenters.includes(centerKey(state));
type Predicate = (state: string) => boolean;
export type PatternSpec = readonly number[] | "eo" | "corner-orientation" | "lse" | "l-center";
type Descriptor = GoalIdentity & {
  label: string; coordinate: typeof PHYSICAL_COORDINATE; cost: typeof UNIT_COST; replay: "fixed-raw-cubejs-v1";
  description: string; prerequisite: string; allowed: readonly ExecutionMove[]; depth: readonly [number, number];
  entry: Predicate; terminal: Predicate; preserve?: Predicate;
  patterns: readonly PatternSpec[]; next?: GoalId;
};

function goal(method: Method, id: GoalId, values: Omit<Descriptor, keyof GoalIdentity | "coordinate" | "cost" | "replay">): Descriptor {
  return { method, id, version: GOAL_VERSION, coordinate: PHYSICAL_COORDINATE, cost: UNIT_COST, replay: "fixed-raw-cubejs-v1", ...values };
}
const firstPatterns = [leftEdges, leftCorners, [...leftEdges.slice(0, 2), ...leftCorners], "l-center"] as const;
const secondPatterns = [rightEdges, rightCorners, [...rightEdges.slice(0, 2), ...rightCorners]] as const;
const f2lPatterns = [cross, middleEdges, [...leftCorners, ...rightCorners]];

export const GOALS: readonly Descriptor[] = [
  goal("roux", "first-block", { label: "First Block", description: "Solve DL, FL, BL, DFL, DBL and the target L center.",
    prerequisite: "Valid cube with the target L center in place.", allowed: OUTER, depth: [11, 15],
    entry: state => state[40] === "L", terminal: left, patterns: firstPatterns, next: "second-block" }),
  goal("roux", "second-block", { label: "Second Block", description: "Solve DR, FR, BR, DFR, DBR and the R center while keeping the left block.",
    prerequisite: "First Block solved and target R center in place.", allowed: SECOND, depth: [13, 18],
    entry: state => left(state) && state[13] === "R", terminal: blocks, preserve: left, patterns: secondPatterns, next: "cmll" }),
  goal("roux", "cmll", { label: "CMLL", description: "Solve and align all U corners and finish with both side blocks. Last-layer edges are unrestricted.",
    prerequisite: "Both side blocks solved.", allowed: OUTER, depth: [13, 17], entry: blocks,
    terminal: state => blocks(state) && upper(state), patterns: [...firstPatterns, ...secondPatterns, upperCorners], next: "lse" }),
  goal("roux", "lse", { label: "LSE", description: "Solve the remaining edges, upper corner alignment and centers in the target frame.",
    prerequisite: "Both blocks solved, corners solved up to U alignment, centers in an M phase.", allowed: LSE, depth: [18, 24],
    entry: state => blocks(state) && alignedCorners(state) && mPhase(state), terminal: state => state === SOLVED_STATE,
    preserve: blocks, patterns: ["lse"] }),
  goal("zz", "eo", { label: "EO", description: "Orient all 12 edges relative to the target frame.", prerequisite: "Physically valid cube in the declared frame.",
    allowed: OUTER, depth: [10, 12], entry: () => true, terminal: eo, patterns: ["eo"], next: "eocross" }),
  goal("zz", "eocross", { label: "EOCross", description: "Orient all edges and solve the four D cross edges.", prerequisite: "Physically valid cube in the declared frame.",
    allowed: OUTER, depth: [12, 16], entry: () => true, terminal: state => eo(state) && alignedCross(state), patterns: ["eo", cross], next: "zz-f2l" }),
  goal("zz", "zz-f2l", { label: "ZZ-F2L", description: "Solve the selected slot, restoring the D cross and previously solved slots at the endpoint.",
    prerequisite: "EOCross solved.", allowed: RUL, depth: [12, 16], entry: state => eo(state) && alignedCross(state),
    terminal: state => eo(state) && alignedCross(state), patterns: ["eo", cross], next: "ocll" }),
  goal("zz", "ocll", { label: "OCLL", description: "Orient all U corners while ending with complete F2L and EO.",
    prerequisite: "EO and F2L complete.", allowed: EO_SAFE, depth: [13, 17], entry: state => eo(state) && f2l(state),
    terminal: state => eo(state) && f2l(state) && upperOriented(state), patterns: [...f2lPatterns, "corner-orientation"], next: "zz-pll" }),
  goal("zz", "zz-pll", { label: "ZZ-PLL", description: "Solve the cube exactly, including final U alignment.",
    prerequisite: "F2L and last-layer orientation complete, with centers in the target positions.", allowed: EO_SAFE, depth: [15, 20],
    entry: state => centerFixed(state) && eo(state) && f2l(state) && upperOriented(state),
    terminal: state => state === SOLVED_STATE, patterns: [...f2lPatterns, upperEdges, upperCorners] }),
];

export function resolveGoal(identity: GoalIdentity) {
  const descriptor = identity && GOALS.find(item => item.method === identity.method && item.id === identity.id && item.version === identity.version);
  if (!descriptor) throw new Error("Unknown method goal or unsupported goal version.");
  return descriptor;
}

const slotPieces: Record<F2LSlot, readonly number[]> = { FR: [8, corner(4)], FL: [9, corner(5)], BR: [11, corner(7)], BL: [10, corner(6)] };
export function prepareGoal(input: FixedInput, use: "search" | "library-v1-replay" = "search") {
  const descriptor = resolveGoal(input.goal);
  const { state, frame } = selectFixedFrame(input.facelets, input.down, input.front, input.basis);
  if ((descriptor.id === "zz-f2l" ? !ALL_F2L_SLOTS.some(slot => slot === input.slot) : input.slot !== null)) {
    throw new Error("Invalid slot for this goal.");
  }
  const slots = input.slot === null ? [] : ALL_F2L_SLOTS.filter(slot => slot === input.slot || isF2LSlotSolved(state, slot));
  const meets = (next: string) => descriptor.terminal(next) && slots.every(slot => isF2LSlotSolved(next, slot));
  const patterns = [...descriptor.patterns, ...slots.map(slot => slotPieces[slot])];
  const scope = JSON.stringify([descriptor.method, descriptor.id, descriptor.version, descriptor.coordinate, descriptor.cost,
    descriptor.allowed, state, frame.down, frame.front, frame.colors, input.slot, slots]);
  // This workflow guard does not change the v1 goal contract used by stored replays.
  const blocked = use === "search" && descriptor.method === "zz" && !centerFixed(state)
    ? "ZZ requires the centers in their target positions. Correct the cube or explicitly reorient the input to the target frame."
    : descriptor.entry(state) ? null : descriptor.prerequisite;
  return { descriptor, state, frame, meets, patterns, scope, ready: blocked === null, blocked };
}

export type PreparedGoal = ReturnType<typeof prepareGoal>;
export function verifyGoalReplay(goal: PreparedGoal, moves: readonly ExecutionMove[]) {
  if (goal.blocked) throw new Error(goal.blocked);
  if (moves.some(move => !goal.descriptor.allowed.includes(move))) throw new Error("Algorithm uses a move outside the goal alphabet.");
  const replay = replayExecution(goal.state, moves);
  const terminal = replay.playback[replay.playback.length - 1];
  const preserve = goal.descriptor.preserve;
  if (!goal.meets(terminal) || (preserve && !replay.playback.every(preserve))) {
    throw new Error("Physical replay does not satisfy the goal or its preservation constraints.");
  }
  return { ...replay, terminal };
}
