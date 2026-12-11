import { createHash } from "node:crypto";
import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { buildCandidate } from "@/app/solver/cfop-playback";
import { solveCFOPAlternativesFromState } from "@/lib/cfop-solver/cfop-solver";
import { DEFAULT_BUDGET, LEGACY_SEARCH_BUDGET, productBudgetMilliseconds, resolveEngineBudget } from "@/lib/cfop-solver/timeBudget";
import { createCubeFaceletStateV1 } from "@/lib/cube/cubeStateV1";
import { applyMoves, SOLVED_STATE } from "@/lib/cube/moves";
import { CFOPAlternativesServiceV1, publicAlternative } from "@/lib/integration/CFOPAlternativesServiceV1";
import { browserEvaluator } from "@/lib/local-compute/browserEvaluate";
import { newAnalysisRecord, newSolutionRecord, normalizeMetadata, parseLocalRecord } from "@/lib/local-library/records";
import { sha256V1 } from "@/lib/solver/solverIdentityV1";
import { serializeCFOPAlternativesRequestV1 } from "@/lib/ui/cfopAlternativesCube";
import { serializeEvaluateRequestV1 } from "@/lib/ui/evaluateCube";

const fixture = new Cube().move("R U2 F2 U' F L2 F' R U2").asString();
const source = "83ee6704c9623b57c8d5f60b0f184c3cf71e4cc4";

describe("local-first computation", () => {
  it("preserves the exact UTF-8 SHA-256 identity, including non-ASCII and malformed UTF-16", () => {
    for (const value of ["", "abc", "あ🧊", String.fromCharCode(0xd800), "URFDLB_FACELETS_V1" + fixture]) {
      expect(sha256V1(value)).toBe(createHash("sha256").update(value, "utf8").digest("hex"));
    }
  });

  it("publishes independently verified CFOP candidates identical to the strict service result", () => {
    const progressive: ReturnType<typeof publicAlternative>[] = [];
    solveCFOPAlternativesFromState(fixture, 4, (candidate, ordinal) => {
      expect(applyMoves(fixture, candidate.result.solution)).toBe(SOLVED_STATE);
      progressive.push(publicAlternative(candidate, ordinal));
    });
    const server = new CFOPAlternativesServiceV1().execute(serializeCFOPAlternativesRequestV1(fixture, 4));
    expect(progressive).toEqual(server.alternatives);
    expect(progressive).toHaveLength(4);
    const winner = buildCandidate(fixture, "pll", progressive[1]);
    expect(winner.finalState).toBe(SOLVED_STATE);
    const backup = newSolutionRecord(fixture, "pll", winner.moves, "CFOP", "browser", winner.source);
    expect(parseLocalRecord(JSON.parse(JSON.stringify(backup)))).toEqual(backup);
    expect(() => parseLocalRecord({...backup, moves: ["R"]})).toThrow();
  });

  it("produces and preserves a canonical status-only browser analysis, with physical identity and trace", async () => {
    const engine = browserEvaluator(source);
    const result = await engine.evaluation.execute(serializeEvaluateRequestV1(fixture));
    expect(result.cubeState.stateId).toBe(createCubeFaceletStateV1(fixture).stateId);
    expect(applyMoves(fixture, result.solution.moves)).toBe(SOLVED_STATE);
    expect(result.domainDemand.executionEpisode.t3Consequences.grip.statusOnlyRecord?.status).toBe("NOT_OBSERVED");
    const warm = await engine.evaluation.execute(serializeEvaluateRequestV1(fixture));
    expect(warm.solution.solver.cacheHit).toBe(true);
    expect(warm.domainDemand).toEqual(result.domainDemand);
    const document = { schemaVersion: "1.0", requestId: "browser-fixture", result };
    const record = newAnalysisRecord(fixture, document, "Analysis", "browser");
    expect(parseLocalRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
    expect(() => newAnalysisRecord(SOLVED_STATE, document, "Analysis", "browser")).toThrow();
  }, 30_000);

  it("keeps UI duration and legacy search depth independent, and bounds custom durations", () => {
    expect(productBudgetMilliseconds(DEFAULT_BUDGET)).toBe(6000);
    const legacy = LEGACY_SEARCH_BUDGET.deep;
    expect(resolveEngineBudget("deep", undefined, legacy)).toBe(15000);
    expect(resolveEngineBudget("standard", 120000, 2400)).toBe(120000);
    expect(productBudgetMilliseconds({preset:"custom", seconds:300})).toBe(120000);
    expect(() => resolveEngineBudget("standard", 120001, 2400)).toThrow();
  });

  it("normalizes multi-tag metadata while bounding backups", () => {
    const meta = normalizeMetadata({ name:" Test ", notes:"Notes", favorite:true, tags:[" PLL ","Roux", "PLL"] });
    expect(meta).toMatchObject({name:"Test", notes:"Notes", favorite:true, tags:["PLL","Roux"]});
    expect(() => normalizeMetadata({...meta, tags:["X".repeat(41)]})).toThrow();
  });
});
