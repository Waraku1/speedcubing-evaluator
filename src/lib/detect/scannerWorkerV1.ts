/// <reference lib="webworker" />

import * as ort from "onnxruntime-web/wasm";
import { runScannerInferenceV1 } from "./visionOnnx";
import { verifyLocalScannerModel } from "../release/scannerAsset";
import {
  isScannerWorkerInboundV1,
  type ScannerWorkerInboundV1,
  type ScannerWorkerOutboundV1,
} from "./scannerMessagesV1";

const workerScope = self as unknown as DedicatedWorkerGlobalScope;
const canvas = new OffscreenCanvas(640, 640);
const context = canvas.getContext("2d", { willReadFrequently: true });
const workerStartedAt = performance.now();
let session: ort.InferenceSession | null = null;
let activeGeneration = -1;
let queue = Promise.resolve();

function send(message: ScannerWorkerOutboundV1): void {
  workerScope.postMessage(message);
}

async function releaseSession(): Promise<void> {
  const current = session;
  session = null;
  if (current !== null) await current.release();
}

async function handleMessage(message: ScannerWorkerInboundV1): Promise<void> {
  if (message.type === "LOAD_MODEL") {
    activeGeneration = message.generation;
    try {
      send({ type: "WORKER_STARTED", generation: message.generation });
      await releaseSession();
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      const sessionCreateStartedAt = performance.now();
      send({
        type: "SESSION_CREATE_STARTED",
        generation: message.generation,
        workerStartedToSessionCreateStartMs:
          sessionCreateStartedAt - workerStartedAt,
      });
      const options: ort.InferenceSession.SessionOptions = {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
      };
      // Use only the pinned model URL or a separately verified local file.
      const bytes = "modelBytes" in message ? message.modelBytes : await (async () => {
        const response = await fetch(message.modelUrl, {credentials:"same-origin", redirect:"error"});
        if (!response.ok) throw new Error("Scanner model request failed");
        return response.arrayBuffer();
      })();
      if (!(await verifyLocalScannerModel(bytes))) throw new Error("Unverified Scanner model");
      const loaded = await ort.InferenceSession.create(new Uint8Array(bytes), options);
      const sessionCreateDurationMs = performance.now() - sessionCreateStartedAt;
      if (activeGeneration !== message.generation) {
        await loaded.release();
        return;
      }
      send({
        type: "SESSION_CREATE_COMPLETED",
        generation: message.generation,
        sessionCreateDurationMs,
      });
      session = loaded;
      send({ type: "MODEL_READY", generation: message.generation });
    } catch {
      if (activeGeneration === message.generation) {
        send({
          type: "WORKER_ERROR",
          generation: message.generation,
          code: "MODEL_LOAD_FAILED",
        });
      }
    }
    return;
  }

  if (message.type === "DISPOSE") {
    activeGeneration = -1;
    await releaseSession();
    send({ type: "DISPOSED", generation: message.generation });
    return;
  }

  const startedAt = performance.now();
  try {
    if (message.generation !== activeGeneration || session === null || context === null) {
      return;
    }
    const result = await runScannerInferenceV1(
      session,
      message.bitmap,
      canvas,
      context
    );
    if (message.generation !== activeGeneration) return;
    const durationMs = performance.now() - startedAt;
    if (typeof result === "string") {
      send({
        type: "NO_DETECTION",
        generation: message.generation,
        requestId: message.requestId,
        durationMs,
        cause: result,
      });
    } else {
      send({
        type: "INFERENCE_RESULT",
        generation: message.generation,
        requestId: message.requestId,
        colors: result.colors,
        points: result.points,
        durationMs,
      });
    }
  } catch {
    if (message.generation === activeGeneration) {
      send({
        type: "WORKER_ERROR",
        generation: message.generation,
        code: "INFERENCE_FAILED",
      });
    }
  } finally {
    message.bitmap.close();
  }
}

workerScope.addEventListener("message", (event: MessageEvent<unknown>) => {
  if (!isScannerWorkerInboundV1(event.data)) return;
  const message = event.data;
  queue = queue.then(() => handleMessage(message));
});
