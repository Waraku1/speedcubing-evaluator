import { applyMoves, SOLVED_STATE } from "@/lib/cube/moves";
import { ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSolved, isF2LSlotSolved, isOLLSolved } from "@/lib/cfop-solver/detection";
import { classifyCfopCase, type CaseClassification } from "@/lib/cfop-cases/recognition";
import { requestLocalAlternatives, requestLocalCFOP } from "@/lib/local-compute/cfopClient";
import type { CFOPAlternativeV1 } from "@/types/cfop-alternatives-v1";
import type { CFOPF2LSlotV1, CFOPResultV1 } from "@/types/cfop-v1";
import type { MoveV1 } from "@/types/solver-v1";

const PHASES = ["cross", "f2l", "oll", "pll"] as const;
export type WorkbenchGoal = (typeof PHASES)[number];
export type WorkbenchMode = "complete" | "partial";

export type Segment = {
  phase: WorkbenchGoal | "auf";
  slot?: CFOPF2LSlotV1;
  start: number;
  end: number;
  moves: readonly MoveV1[];
  htm: number;
  qtm: number;
  stateBefore: string;
  stateAfter: string;
  classification?: CaseClassification;
  technique?: string;
  sourceIds: readonly string[];
  intermediate?: { index: number; classification: CaseClassification };
};

const cost = (moves: readonly MoveV1[]) => moves.reduce((sum, move) => sum + (move.endsWith("2") ? 2 : 1), 0);

type PhaseInput = {
  moves: readonly MoveV1[]; caseId?: string; algorithmIds?: readonly string[];
};
export type CandidateInput = {
  ordinal: number;
  strategy: CFOPAlternativeV1["strategy"];
  phases: Record<WorkbenchGoal, PhaseInput> & { f2l: {
    solvedOrder: readonly CFOPF2LSlotV1[];
    stages: readonly { slot: CFOPF2LSlotV1; moves: readonly MoveV1[]; macroIds?: readonly string[] }[];
  }};
  solution: { moves: readonly MoveV1[] };
};

export function canonicalCandidate(result: CFOPResultV1): CandidateInput {
  return { ordinal: 1, strategy: "DEFAULT", solution: result.solution, phases: {
    ...result.phases, f2l: { ...result.phases.f2l, stages: result.phases.f2l.slots },
  }};
}

function isReached(state: string, goal: WorkbenchGoal) {
  if (goal === "pll") return state === SOLVED_STATE;
  if (!isAlignedCrossSolved(state).solved) return false;
  if (goal === "cross") return true;
  if (!isF2LSolved(state).solved) return false;
  return goal === "f2l" || isOLLSolved(state);
}

export function buildCandidate(initialState: string, goal: WorkbenchGoal, input?: CandidateInput) {
  const reached = isReached(initialState, goal);
  const playback = [initialState];
  const moves: MoveV1[] = [];
  const segments: Segment[] = [];
  const phaseLengths = { cross: 0, f2l: 0, oll: 0, pll: 0 };
  const lastState = () => playback[playback.length - 1];
  function append(phase: Segment["phase"], sequence: readonly MoveV1[], slot?: CFOPF2LSlotV1,
    sourceIds: readonly string[] = [], technique?: string, classificationOverride?: CaseClassification) {
    const start = moves.length;
    const stateBefore = lastState();
    const classification = classificationOverride ?? (phase === "cross" ? undefined
      : phase === "auf" ? { kind: "auf", phase: "PLL" } as const : classifyCfopCase(stateBefore, phase, slot));
    for (const move of sequence) {
      playback.push(applyMoves(lastState(), [move]));
      moves.push(move);
    }
    let intermediate;
    if (classification?.kind === "extraction") {
      for (let index = start + 1; index < moves.length; index++) {
        const actual = classifyCfopCase(playback[index], "f2l", slot);
        if (actual.kind === "f2l") { intermediate = { index, classification: actual }; break; }
      }
    }
    segments.push({ phase, slot, moves: sequence, start, end: moves.length, htm: sequence.length,
      qtm: cost(sequence), stateBefore, stateAfter: lastState(), classification, technique, sourceIds, intermediate });
  }
  const phases = PHASES.slice(0, PHASES.indexOf(goal) + 1);
  for (const phase of phases) {
    const details = input?.phases[phase];
    const sequence = details?.moves ?? [];
    phaseLengths[phase] = sequence.length;
    if (phase === "f2l") {
      const info = input?.phases.f2l;
      const stages = info?.solvedOrder.map(slot => {
        const item = info.stages.find(stage => stage.slot === slot);
        if (!item) throw new Error("Missing verified F2L slot.");
        return item;
      }) ?? [];
      if (stages.flatMap(stage => stage.moves).join(" ") !== sequence.join(" ")) throw new Error("F2L move boundaries disagree.");
      const initiallySolved = ALL_F2L_SLOTS.filter(slot => isF2LSlotSolved(lastState(), slot) && !info?.solvedOrder.includes(slot));
      for (const slot of initiallySolved) append(phase, [], slot);
      for (const stage of stages) append(phase, stage.moves, stage.slot, stage.macroIds);
    } else if (phase === "pll" && sequence.length && sequence.at(-1)?.startsWith("U") &&
      classifyCfopCase(applyMoves(lastState(), sequence.slice(0, -1)), "pll").kind === "auf") {
      if (sequence.length > 1) append(phase, sequence.slice(0, -1), undefined, details?.algorithmIds, details?.caseId);
      append("auf", sequence.slice(-1), undefined, sequence.length === 1 ? details?.algorithmIds : [],
        sequence.length === 1 ? details?.caseId : undefined);
    } else {
      append(phase, sequence, undefined, details?.algorithmIds, details?.caseId);
    }
    if (!isReached(lastState(), phase)) throw new Error("Playback does not reach its declared phase boundary.");
  }
  if (input && goal === "pll" && moves.join(" ") !== input.solution.moves.join(" ")) throw new Error("Playback moves disagree with the verified solution.");
  if (!isReached(lastState(), goal)) throw new Error("Playback did not reach the requested goal.");
  return {
    id: moves.join(" "), ordinal: input?.ordinal ?? 1, strategy: input?.strategy ?? "DEFAULT",
    source: input, segments, playback, moves, phaseLengths, htm: moves.length, qtm: cost(moves),
    solvedOrder: input?.phases.f2l.solvedOrder ?? [], initialState, finalState: lastState(), reached,
  };
}

export type CompleteCandidate = ReturnType<typeof buildCandidate>;
export type CandidateOrder = "preferred" | "generation" | "qtm";
export function sortCandidates(candidates: readonly CompleteCandidate[], order: CandidateOrder) {
  return [...candidates].sort((a, b) => (order === "generation" ? a.ordinal - b.ordinal
    : order === "qtm" ? a.qtm - b.qtm || a.htm - b.htm : a.htm - b.htm || a.qtm - b.qtm)
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export type WorkbenchResult = {
  mode: WorkbenchMode; goal: WorkbenchGoal; candidates: CompleteCandidate[];
  fallback: boolean; pending?: boolean; cancelled?: boolean;
};

export async function loadCFOPPlayback(facelets: string, mode: WorkbenchMode, partialGoal: WorkbenchGoal, signal: AbortSignal,
  observe?: (result: WorkbenchResult) => void): Promise<WorkbenchResult> {
  const goal = mode === "complete" ? "pll" : partialGoal;
  if (isReached(facelets, goal)) return { mode, goal, candidates: [buildCandidate(facelets, goal)], fallback: false };
  async function complete<T>(start: () => { result: Promise<T>; cancel(): void }) {
    signal.throwIfAborted();
    const operation = start();
    signal.addEventListener("abort", operation.cancel, { once: true });
    try {
      const result = await operation.result;
      signal.throwIfAborted();
      return result;
    } finally {
      signal.removeEventListener("abort", operation.cancel);
    }
  }
  if (mode === "complete") {
    try {
      const seen: CompleteCandidate[] = [];
      const { alternatives } = await complete(() => requestLocalAlternatives(facelets, 4, item => {
        if (signal.aborted || !observe) return;
        try { seen.push(buildCandidate(facelets, goal, item)); }
        catch { return; } // The final strict contract will reject an incompatible candidate.
        observe({ mode, goal, candidates: [...seen], fallback: false, pending: true });
      }));
      return { mode, goal, candidates: sortCandidates(alternatives.map(item => buildCandidate(facelets, goal, item)), "preferred"), fallback: false };
    } catch {
      signal.throwIfAborted();
    }
  }
  const { result } = await complete(() => requestLocalCFOP(facelets));
  return { mode, goal, candidates: [buildCandidate(facelets, goal, canonicalCandidate(result))], fallback: mode === "complete" };
}
