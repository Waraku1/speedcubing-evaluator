import { isCoverage } from "@/lib/experimental-execution/coverage";
import { buildCandidate, canonicalCandidate, type CandidateInput, type WorkbenchGoal } from "@/app/solver/cfop-playback";
import { createCubeFaceletStateV1 } from "../cube/cubeStateV1";
import { applyMove } from "../cube/moves";
import { parseMoveSequenceV1 } from "../solver/moveV1";
import { sha256V1 } from "../solver/solverIdentityV1";
import { verifySolutionV1 } from "../solver/solutionVerifierV1";
import { isRecord, isTimestamp } from "../algorithm-library/algorithmLibrary";
import type { CFOPResultV1 } from "@/types/cfop-v1";
import { parseCFOPResponseV1 } from "../ui/cfopCube";
import { parseEvaluateResponseV1 } from "../ui/evaluateCube";
import type { MoveV1 } from "@/types/solver-v1";

import { originalPlan, directedPlan, verifySlotBoundaries, type ExecutionPlan } from "@/app/solver/execution-plan";
import type { Profile } from "@/app/solver/execution-analysis";
import { isExecutionProfileV1 } from "../experimental-execution/contracts";
import { isProfileV2 } from "../experimental-execution/v2/contracts";
import { isProfile21 } from "../experimental-execution/v2_1/contracts";
import { centerKey } from "../goal-search/physical";

type Origin = "browser" | "account-copy" | "server-compatibility";
type RecordBase = { id: string; facelets: string; createdAt: string; name: string; origin: Origin };
type CompleteRecord = RecordBase & {
  kind: "solution";
  goal: WorkbenchGoal;
  moves: readonly MoveV1[];
  cfop?: CandidateInput;
};
type AnalysisRecord = RecordBase & { kind: "analysis"; document: unknown; cfop?: CFOPResultV1 };
export type LocalRecord = CompleteRecord | AnalysisRecord | ReturnType<typeof newSegmentRecord>;

export function newSegmentRecord(plan: ExecutionPlan, index:number, goal:WorkbenchGoal, profile: Profile) {
  verifySlotBoundaries(plan.parent);
  const row = plan.segments[index];
  if (!row?.moves.length || !plan.parent.source) throw new Error("Missing CFOP segment.");
  const data = {
    version:"cfop-segment-v1", method:"CFOP", goal, variant:plan.variant, index,
    parentInput:plan.parent.initialState, parentId:plan.id, cfop:parseCFOPSource(plan.parent.source),
    phase:row.phase, slot:row.slot, start:row.start, end:row.end, moves:row.moves,
    facelets:row.stateBefore, finalState:row.stateAfter, frame:centerKey(row.stateBefore),
    classification:row.classification, profile:profile ?? "legacy",
  } as const;
  return {...data, kind:"segment" as const, origin:"browser" as const, createdAt:new Date().toISOString(),
    name:["CFOP",row.phase.toUpperCase(),row.slot,plan.variant ? "Y variant" : "Original"].filter(Boolean).join(" · "),
    id:"segment:" + sha256V1(JSON.stringify(data))};
}

function parseSegment(v: Record<string,unknown>) {
  if (v.origin !== "browser" || typeof v.parentInput !== "string" || !named(v.goal,goalNames) ||
      typeof v.index !== "number" || !Number.isInteger(v.index) ||
      !(v.profile === "legacy" || isCoverage(v.profile) || isExecutionProfileV1(v.profile) || isProfileV2(v.profile) || isProfile21(v.profile))) {
    throw new Error("Invalid segment provenance.");
  }
  createCubeFaceletStateV1(v.parentInput);
  const parent = buildCandidate(v.parentInput, v.goal, parseCFOPSource(v.cfop));
  const plan = v.variant ? directedPlan(parent) : originalPlan(parent);
  if (!plan) throw new Error("Unverifiable execution plan.");
  const verified = newSegmentRecord(plan,v.index,v.goal,v.profile === "legacy" ? undefined : v.profile);
  for (const [key,value] of Object.entries(verified)) {
    if (key !== "createdAt" && JSON.stringify(value) !== JSON.stringify(v[key])) throw new Error("Segment replay mismatch.");
  }
  return verified;
}
export type LocalMetadata = { name?: string; notes: string; favorite: boolean; tags: string[]; model?: string };

export const goalNames = ["cross", "f2l", "oll", "pll"] as const;
const slotNames = ["FR", "FL", "BR", "BL"] as const;

function named<T extends readonly string[]>(value: unknown, names: T): value is T[number] {
  return typeof value === "string" && names.some(name => name === value);
}

function rawIds(value: unknown): readonly string[] | undefined {
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length > 512 || !value.every(id => typeof id === "string" && id.length <= 128)) {
    throw new Error("Invalid solution provenance IDs.");
  }
  return value;
}

function requireRecord(v: unknown) {
  if (!isRecord(v)) throw new Error("Invalid local record.");
  return v;
}

function parseCFOPSource(value: unknown): CandidateInput {
  const source = requireRecord(value);
  if (!named(source.strategy, ["DEFAULT", "CROSS_VARIANT", "F2L_FIRST_SLOT"] as const) ||
      typeof source.ordinal !== "number" || !Number.isInteger(source.ordinal) || source.ordinal < 1 || source.ordinal > 4) {
    throw new Error("Invalid local CFOP strategy.");
  }
  const phases = requireRecord(source.phases);
  const solution = requireRecord(source.solution);
  const f2l = requireRecord(phases.f2l);
  if (!Array.isArray(f2l.solvedOrder) || !Array.isArray(f2l.stages) || f2l.solvedOrder.length > 4 ||
      new Set(f2l.solvedOrder).size !== f2l.solvedOrder.length || f2l.stages.length > 4) throw new Error("Invalid F2L slot order.");
  const phase = (value: unknown) => {
    const item = requireRecord(value);
    return { moves: parseMoveSequenceV1(item.moves),
      caseId: typeof item.caseId === "string" && item.caseId.length <= 128 ? item.caseId : undefined,
      algorithmIds: rawIds(item.algorithmIds) };
  };
  return {
    strategy: source.strategy, ordinal: source.ordinal, solution: { moves: parseMoveSequenceV1(solution.moves) },
    phases: { cross: phase(phases.cross), oll: phase(phases.oll), pll: phase(phases.pll), f2l: {
      ...phase(f2l),
      solvedOrder: f2l.solvedOrder.map(slot => {
        if (!named(slot, slotNames)) throw new Error("Unknown F2L slot.");
        return slot;
      }),
      stages: f2l.stages.map(value => {
        const stage = requireRecord(value);
        if (!named(stage.slot, slotNames)) throw new Error("Unknown F2L slot.");
        return {slot: stage.slot, moves: parseMoveSequenceV1(stage.moves), macroIds: rawIds(stage.macroIds)};
      }),
    }},
  };
}

function validateAnalysis(facelets: string, document: unknown) {
  const analysis = parseEvaluateResponseV1(document, true);
  const cube = createCubeFaceletStateV1(facelets);
  verifySolutionV1(cube, analysis.solution.moves);
  let replay = facelets;
  if (analysis.cube.stateId !== cube.stateId) throw new Error("Analysis input identity differs.");
  for (const [index, move] of analysis.solution.moves.entries()) {
    replay = applyMove(replay, move);
    if (createCubeFaceletStateV1(replay).stateId !== analysis.trace.cubeStateBoundaries[index + 1].stateId) {
      throw new Error("Analysis trace differs from independent replay.");
    }
  }
  return analysis;
}

export function parseLocalRecord(value: unknown): LocalRecord {
  const v = requireRecord(value);
  if (typeof v.id !== "string" || !/^(solution|analysis|segment):[a-f\d]{64}$/.test(v.id) ||
      typeof v.facelets !== "string" || !isTimestamp(v.createdAt) || typeof v.name !== "string" || v.name.length > 200 ||
      !named(v.origin, ["browser", "account-copy", "server-compatibility"] as const)) throw new Error("Invalid local record metadata.");
  const base = { id: v.id, facelets: v.facelets, createdAt: v.createdAt, name: v.name, origin: v.origin };
  if (v.kind === "segment") return {...parseSegment(v),createdAt:v.createdAt};
  const cube = createCubeFaceletStateV1(v.facelets);
  if (v.kind === "analysis") {
    const analysis = validateAnalysis(v.facelets, v.document);
    const id = analysisKey(analysis.demand.artifactId, v.origin);
    if (id !== base.id) throw new Error("Analysis record identity differs.");
    let cfop: CFOPResultV1 | undefined;
    if (v.cfop !== undefined) {
      cfop = parseCFOPResponseV1({schemaVersion:"1.0", requestId:"local-copy", result:v.cfop}, true).result;
      if (cube.stateId !== cfop.input.stateId) throw new Error("CFOP snapshot input identity differs.");
      buildCandidate(v.facelets, "pll", canonicalCandidate(cfop));
    }
    return {...base, kind: "analysis", document: v.document, ...(cfop ? {cfop} : {})};
  }
  if (v.kind !== "solution" || !named(v.goal, goalNames)) throw new Error("Unknown record type or goal.");
  const moves = parseMoveSequenceV1(v.moves);
  const cfop = v.cfop === undefined ? undefined : parseCFOPSource(v.cfop);
  if (cfop || v.goal !== "pll" || moves.length === 0) {
    const candidate = buildCandidate(v.facelets, v.goal, cfop);
    if (candidate.moves.join(" ") !== moves.join(" ")) throw new Error("Stored CFOP moves differ from its phases.");
  } else verifySolutionV1(cube, moves);
  const id = solutionKey(v.facelets, v.goal, v.origin, moves, cfop);
  if (base.id !== id) throw new Error("Solution record identity differs.");
  return {...base, kind: "solution", goal: v.goal, moves, cfop};
}

function solutionKey(facelets: string, goal: WorkbenchGoal, origin: Origin, moves: readonly MoveV1[], cfop?: CandidateInput) {
  const slotContext = cfop ? cfop.phases.f2l.solvedOrder.join(",") + ":" + goalNames.map(phase => cfop.phases[phase].moves.length).join(",") : "unsegmented";
  return "solution:" + sha256V1([facelets, goal, origin, slotContext, moves.join(" ")].join("|"));
}

function analysisKey(artifactId: string, origin: Origin) {
  return "analysis:" + sha256V1(origin + "|" + artifactId);
}

export function newSolutionRecord(facelets: string, goal: WorkbenchGoal, moves: readonly MoveV1[], name: string, origin: Origin, cfop?: CandidateInput) {
  return parseLocalRecord({ kind: "solution", id: solutionKey(facelets, goal, origin, moves, cfop),
    facelets, createdAt: new Date().toISOString(), name, origin, goal, moves, cfop });
}

export function newAnalysisRecord(facelets: string, document: unknown, name: string, origin: Origin, cfop?: CFOPResultV1) {
  const analysis = parseEvaluateResponseV1(document, true);
  return parseLocalRecord({ kind: "analysis", id: analysisKey(analysis.demand.artifactId, origin), facelets, name,
    origin, document, cfop, createdAt: new Date().toISOString() });
}

export function normalizeMetadata(value: unknown): LocalMetadata {
  const v = requireRecord(value);
  if (typeof v.notes !== "string" || v.notes.length > 4_000 || typeof v.favorite !== "boolean" ||
      (v.name !== undefined && (typeof v.name !== "string" || v.name.trim().length === 0 || v.name.length > 200)) ||
      (v.model !== undefined && (typeof v.model !== "string" || v.model.length > 1500)) ||
      !Array.isArray(v.tags) || v.tags.length > 20 || !v.tags.every(tag => typeof tag === "string" && tag.length <= 40)) {
    throw new Error("Use up to 20 tags of 40 characters and 4,000 characters of notes.");
  }
  if (v.model !== undefined) {
    const profile:unknown = JSON.parse(v.model);
    if (!(isCoverage(profile) || isExecutionProfileV1(profile) || isProfileV2(profile) || isProfile21(profile) ||
        (isRecord(profile) && profile.model === "legacy" &&
          (profile.sliceDemand === undefined || typeof profile.sliceDemand === "boolean")))) {
      throw new Error("Unknown saved comparison profile.");
    }
  }
  return { name: v.name?.trim(), notes: v.notes, favorite: v.favorite, model: v.model,
    tags: [...new Set(v.tags.map(tag => tag.trim()).filter(Boolean))] };
}
