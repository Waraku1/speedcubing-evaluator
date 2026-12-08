import Cube from "cubejs";
import { pathToFileURL } from "node:url";
import { CUBE_FACES, parseExecutionAlgorithm } from "../src/lib/cube/executionNotation";
import { SOLVED_STATE } from "../src/lib/cube/moves";
import { ALL_F2L_SLOTS, isAlignedCrossSolved, isF2LSlotSolved, isF2LSolved, isOLLSolved } from "../src/lib/cfop-solver/detection";
import { replayExecution, selectFrame } from "../src/lib/cfop-solver/substep-frame";
import { searchSubstep } from "../src/lib/cfop-solver/substep-search";
import { executionComparisonPoint21, executionComparisonPointV2 } from "../src/lib/cfop-solver/substep-comparison";
import type { SearchStage } from "../src/lib/cfop-solver/substep-types";
import { TECHNIQUES_V2 } from "../src/lib/experimental-execution/v2/catalog";
import { OBSERVATION_CHANNELS_V2, profileV2 } from "../src/lib/experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "../src/lib/experimental-execution/v2/simulate";
import type { EvidenceKind } from "../src/lib/experimental-execution/v2/evidence";
import { TECHNIQUES_21 } from "../src/lib/experimental-execution/v2_1/catalog";
import { CHANNELS_21, profile21 } from "../src/lib/experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "../src/lib/experimental-execution/v2_1/simulate";

const DIAGNOSTICS = [
  "R U R' U'", "R U R'", "L' U' L", "R U R' U R U2 R'",
  "R U2 R' U' R U' R'", "F R U R' U' F'", "M2 U M2 U2 M2 U M2",
  "R U R' U' R' F R2 U' R' U' R U R' F'", "Rw U R' U' Rw' F R F'",
] as const;
const down = "D", front = "F";
const frame = { down, front, colors: selectFrame(SOLVED_STATE, down, front).frameColors } as const;
const v2 = profileV2("right", "abstract-neutral");
const v21 = profile21("right", "abstract-neutral");

function countEvidence() {
  return { SOURCE_DESCRIBED: 0, VIDEO_OBSERVED: 0, DERIVED_GEOMETRY: 0, MODEL_ASSUMPTION: 0, UNKNOWN: 0 };
}

export function diagnosticCoverage() {
  const evidence = { v2: countEvidence(), v21: countEvidence() };
  function countFields(target: Record<EvidenceKind, number>, event: {
    hand: { evidence: EvidenceKind }; digits: { evidence: EvidenceKind };
    contact: { evidence: EvidenceKind }; detail: { evidence: EvidenceKind };
    mechanism?: { evidence: EvidenceKind }; direction?: { evidence: EvidenceKind }; supportDigits?: { evidence: EvidenceKind };
  }) {
    for (const field of [event.hand, event.digits, event.contact, event.detail, event.mechanism, event.direction, event.supportDigits]) {
      if (field) target[field.evidence]++;
    }
  }
  const rows = DIAGNOSTICS.map(algorithm => {
    const replay = replayExecution(SOLVED_STATE, parseExecutionAlgorithm(algorithm));
    const old = analyzeExecutionV2(replay, frame, v2, true);
    const next = analyzeExecution21(replay, frame, v21, true);
    for (const step of old.traces[0].steps) for (const event of step.events) countFields(evidence.v2, event);
    for (const step of next.traces[0].steps) for (const event of step.events) countFields(evidence.v21, event);
    return {
      algorithm, actions: replay.moves.length,
      v2: {
        comparable: executionComparisonPointV2(replay.moves.length, old) !== null, modeled: old.modeledActions,
        observations: old.observations, unknownTechniques: old.unknownTechniques,
        explicitRepositions: old.traces[0].steps.flatMap(step => step.events).filter(event => event.kind === "REPOSITION").length,
      },
      v21: {
        comparable: executionComparisonPoint21(replay.moves.length, next) !== null, modeled: next.modeledActions,
        observations: next.observations, unknownTechniques: next.unknownTechniques,
        explicitRepositions: next.traces[0].steps.flatMap(step => step.events).filter(event => event.kind === "REPOSITION").length,
      },
    };
  });
  const restrictedTokens = [...new Set(TECHNIQUES_21.filter(technique => technique.context).map(technique => technique.token))].sort();
  const unrestrictedTokens = [...new Set(TECHNIQUES_21.filter(technique => !technique.context).map(technique => technique.token))].sort();
  const coveredTokens = new Set<string>([...unrestrictedTokens, ...restrictedTokens]);
  const allTokens = [...CUBE_FACES, ...CUBE_FACES.map(face => face + "w"), "M", "E", "S", "x", "y", "z"]
    .flatMap(base => ["", "'", "2"].map(suffix => base + suffix));
  return {
    catalog: {
      v2: { techniques: TECHNIQUES_V2.length, unrestrictedTokens: [...new Set(TECHNIQUES_V2.map(technique => technique.token.value))].sort() },
      v21: { techniques: TECHNIQUES_21.length, unrestrictedTokens, contextualTokens: restrictedTokens,
        unsupportedTokens: allTokens.filter(token => !coveredTokens.has(token)) },
    },
    startingConditions: { facelets: SOLVED_STATE, down, front, handPreference: "right", start: "abstract-neutral" },
    rows, evidence, totals: {
      actions: rows.reduce((sum, row) => sum + row.actions, 0),
      fullyComparableV2: rows.filter(row => row.v2.comparable).length,
      fullyComparableV21: rows.filter(row => row.v21.comparable).length,
      v2KnownActions: Object.fromEntries(OBSERVATION_CHANNELS_V2.map(({ key }) => [key, rows.reduce((sum, row) => sum + row.v2.observations[key].knownActions, 0)])),
      v21KnownActions: Object.fromEntries(CHANNELS_21.map(({ key }) => [key, rows.reduce((sum, row) => sum + row.v21.observations[key].knownActions, 0)])),
    },
  };
}

function solverCoverage() {
  const fixtures: readonly [SearchStage, string, "standard" | "deep"][] = [
    ["f2l", "R U R'", "standard"], ["oll", "R U R' U R U2 R'", "standard"],
    ["pll", "M2 U M2 U2 M2 U M2", "standard"], ["f2l", "R U R'", "deep"],
  ];
  return fixtures.map(([stage, scramble, depth]) => {
    const cube = new Cube().move(scramble);
    const facelets = cube.move(cube.upright()).asString();
    return { stage, scramble, depth, searches: [v2, v21].map(executionProfile => {
      const result = searchSubstep({ facelets, stage, slot: "FR", slices: true, down, front, depth,
        strategy: "multi-objective", executionProfile });
      const comparable = result.candidates.find(item => item.execution21
        ? executionComparisonPoint21(item.turnCount, item.execution21)
        : item.executionV2 && executionComparisonPointV2(item.turnCount, item.executionV2));
      const example = comparable ?? result.candidates[0];
      if (!example) throw new Error(`Search returned no candidate for ${stage} · ${depth}.`);
      const initial = selectFrame(facelets, down, front).state;
      const verified = replayExecution(initial, parseExecutionAlgorithm(example.algorithm));
      const goal = stage === "pll" ? verified.finalState === SOLVED_STATE : stage === "oll"
        ? isF2LSolved(verified.finalState).solved && isOLLSolved(verified.finalState)
        : isAlignedCrossSolved(verified.finalState).solved &&
          ALL_F2L_SLOTS.every(slot => isF2LSlotSolved(verified.finalState, slot));
      if (!goal || verified.playback.some((state, index) => state !== example.playback[index])) {
        throw new Error(`Candidate failed independent replay for ${stage} · ${depth}.`);
      }
      return {
        version: executionProfile.model, milliseconds: Math.round(result.elapsedMs), status: result.status,
        provenLength: result.provenLength, comparable: result.comparison?.comparableCount,
        incomplete: result.comparison?.unsupportedCount,
        example: { algorithm: example.algorithm, comparable: comparable !== undefined, goalVerified: true },
      };
    }) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify({ diagnostics: diagnosticCoverage(),
    ...(!process.argv.includes("--diagnostics-only") && { solver: solverCoverage() }) }, null, 2));
}
