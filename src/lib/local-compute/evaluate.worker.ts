import type { EvaluateRequestV1 } from "../../types/evaluate-v1";
import { EvaluateV1Error } from "../integration/evaluateErrorsV1";
import { browserEvaluator } from "./browserEvaluate";

let engine: ReturnType<typeof browserEvaluator> | undefined;
self.onmessage = async ({data: {id, request}}: MessageEvent<{id: number; request: EvaluateRequestV1}>) => {
  try {
    engine ??= browserEvaluator(process.env.NEXT_PUBLIC_AES_BUILD_COMMIT ?? "");
    const before = engine.initializationMs();
    const result = await engine.evaluation.execute(request);
    self.postMessage({id, metrics: { initializationMs: engine.initializationMs() - before }, result: {schemaVersion: "1.0", requestId: `browser-evaluate-${crypto.randomUUID()}`, result}});
  } catch (cause) {
    self.postMessage({id, error: {
      code: cause instanceof EvaluateV1Error ? cause.code : "SOLVER_UNAVAILABLE",
      message: cause instanceof Error ? cause.message : "Local evaluation failed.",
    }});
  }
};
