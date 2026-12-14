import type { EvaluateRequestV1 } from "../../types/evaluate-v1";
import { parseEvaluateResponseV1, serializeEvaluateRequestV1 } from "../ui/evaluateCube";
import { localWorker } from "./workerClient";

const run = localWorker<EvaluateRequestV1, unknown>(
  () => new Worker(new URL("./evaluate.worker.ts", import.meta.url), { type: "module" }), 120_000,
);

export function evaluateLocally(facelets: string) {
  const job = run(serializeEvaluateRequestV1(facelets));
  return { cancel: job.cancel, result: job.result.then(payload => parseEvaluateResponseV1(payload, true)) };
}
