import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { POST as evaluate } from "../../src/app/api/evaluate/route";
import { POST as cfop } from "../../src/app/api/cfop/route";
import { POST as alternatives } from "../../src/app/api/cfop/alternatives/route";
import { createEvaluatePostHandlerV1 } from "../../src/lib/integration/evaluateRouteV1";
import { createCFOPPostHandlerV1 } from "../../src/lib/integration/cfopRouteV1";
import { createCFOPAlternativesPostHandlerV1 } from "../../src/lib/integration/cfopAlternativesRouteV1";
import { createSavedAnalysisPostHandlerV1 } from "../../src/lib/saved-analysis/savedAnalysisRouteV1";
import { serverComputationEnabled } from "../../src/lib/release/serverComputation";

function post() {
  return new NextRequest("http://localhost", {method:"POST", body:"invalid input", headers:{"content-type":"text/plain"}});
}

afterEach(() => { vi.unstubAllEnvs(); });

describe("local-first server policy", () => {
  it.each([undefined, "0", "false", "true"])("rejects computation before parsing with policy %s", async setting => {
    vi.stubEnv("AES_SERVER_COMPUTATION", setting ?? "");
    if (setting === undefined) delete process.env.AES_SERVER_COMPUTATION;
    for (const handler of [evaluate, cfop, alternatives]) {
      const response = await handler(post());
      expect(response.status).toBe(503);
      expect(response.headers.get("cache-control")).toBe("no-store");
      expect(await response.json()).toMatchObject({
        schemaVersion:"1.0", error:{code:"SERVER_COMPUTATION_DISABLED", stage:"REQUEST", retryable:false},
      });
    }
  });

  it("does not invoke any solver service while disabled", async () => {
    vi.stubEnv("AES_SERVER_COMPUTATION", "0");
    const execute = vi.fn((): never => { throw new Error("Unexpected computation."); });
    for (const handler of [
      createEvaluatePostHandlerV1({execute}, undefined, serverComputationEnabled),
      createCFOPPostHandlerV1({execute}, undefined, serverComputationEnabled),
      createCFOPAlternativesPostHandlerV1({execute}, undefined, serverComputationEnabled),
    ]) expect((await handler(post())).status).toBe(503);
    expect(execute).not.toHaveBeenCalled();
  });

  it("authenticates cloud saves and refuses recomputation before opening storage", async () => {
    vi.stubEnv("AES_SERVER_COMPUTATION", "0");
    const repositoryFactory = vi.fn((): never => { throw new Error("Unexpected storage access."); });
    const authenticated = createSavedAnalysisPostHandlerV1({
      authenticate: async () => ({ownerId:"github:42"}), repositoryFactory,
    });
    const denied = await authenticated(post());
    expect(denied.status).toBe(503);
    expect(await denied.json()).toMatchObject({error:{code:"SERVER_COMPUTATION_DISABLED", retryable:false}});
    const guest = createSavedAnalysisPostHandlerV1({authenticate: async () => null, repositoryFactory});
    expect((await guest(post())).status).toBe(401);
    expect(repositoryFactory).not.toHaveBeenCalled();
  });
});
