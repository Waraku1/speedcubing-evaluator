import type { CFOPRequestV1, CFOPResultV1 } from "../../types/cfop-v1";
import type { CFOPAlternativeV1, CFOPAlternativesRequestV1, CFOPAlternativesResultV1 } from "../../types/cfop-alternatives-v1";
import { parseCFOPResponseV1, serializeCFOPRequestV1 } from "../ui/cfopCube";
import { parseCFOPAlternativesResponseV1, serializeCFOPAlternativesRequestV1 } from "../ui/cfopAlternativesCube";
import { localWorker } from "./workerClient";

export type ComputeCFOPRequest = { kind: "single"; payload: CFOPRequestV1 } | { kind: "alternatives"; payload: CFOPAlternativesRequestV1 };

const run = localWorker<ComputeCFOPRequest, CFOPResultV1 | CFOPAlternativesResultV1, CFOPAlternativeV1>(
  () => new Worker(new URL("./cfop.worker.ts", import.meta.url), { type: "module" }), 120_000,
);

export function requestLocalCFOP(facelets: string) {
  const job = run({kind: "single", payload: serializeCFOPRequestV1(facelets)});
  return { cancel: job.cancel, result: job.result.then(result => parseCFOPResponseV1({schemaVersion:"1.0", requestId: "browser-cfop", result}, true)) };
}

export function requestLocalAlternatives(facelets: string, limit: number, observe?: (candidate: CFOPAlternativeV1) => void) {
  const job = run({kind: "alternatives", payload: serializeCFOPAlternativesRequestV1(facelets, limit)}, observe);
  return { cancel: job.cancel, result: job.result.then(result => parseCFOPAlternativesResponseV1(result, true)) };
}
