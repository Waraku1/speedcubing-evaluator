import { AUTOMATIC_CAPTURE_SAMPLES, capturePose, observePose, recentPoseSamples, lifetimeMs, type RecognizedSnapshot, type ScanSample } from "./scannerCaptureV1";
import { scannerPointToDisplayPointV1 } from "./scannerDisplayV1";
import {
  isScannerWorkerOutboundV1,
  type ScannerPointV1,
  type ScannerWorkerInboundV1,
  type ScannerWorkerOutboundV1,
} from "./scannerMessagesV1";
import {
  type CanonicalPoseCaptureV1,
  type ScanPoseNumberV1,
} from "./scanPoseV1";
import type { CubeDraftTokenV1 } from "../ui/cubeDraftV1";

import { SCANNER_MODEL_V1 } from "../release/scannerAsset";

export { SCANNER_MODEL_V1 } from "../release/scannerAsset";

export const SCANNER_RUNTIME_LIMITS_V1 = Object.freeze({
  minimumInferenceIntervalMs: 125,
  modelLoadTimeoutMs: 45_000,
  inferenceTimeoutMs: 2_000,
  cleanupReleaseBudgetMs: 750,
  samplesPerPose: AUTOMATIC_CAPTURE_SAMPLES,
});

export type ScannerRuntimeStatusV1 =
  | "PERMISSION"
  | "MODEL_LOADING"
  | "READY";

export type ScannerRuntimeFailureV1 =
  | "UNSUPPORTED_BROWSER"
  | "CAMERA_DENIED"
  | "CAMERA_FAILED"
  | "MODEL_LOAD_FAILED"
  | "MODEL_LOAD_TIMEOUT"
  | "INFERENCE_FAILED"
  | "INFERENCE_TIMEOUT"
  | "VISIBILITY_LOST";

export type ScannerRuntimeMetricsV1 = Readonly<{
  workerBootstrapDurationMs: number | null;
  workerStartedToSessionCreateStartMs: number | null;
  sessionCreateDurationMs: number | null;
  totalStartToModelReadyMs: number | null;
  inferenceStarted: number;
  inferenceCompleted: number;
  busySkips: number;
  maximumConcurrentInference: number;
  inferenceDurationsMs: readonly number[];
  trackStopLatencyMs: number | null;
  cleanupDurationMs: number | null;
}>;

export type ScannerInitializationDiagnosticV1 =
  | Readonly<{ stage: "WORKER_STARTED"; workerBootstrapDurationMs: number }>
  | Readonly<{
      stage: "SESSION_CREATE_STARTED";
      workerStartedToSessionCreateStartMs: number;
    }>
  | Readonly<{
      stage: "SESSION_CREATE_COMPLETED";
      sessionCreateDurationMs: number;
    }>
  | Readonly<{ stage: "MODEL_READY"; totalStartToModelReadyMs: number }>;

export type ScanDiagnostics = Readonly<{
  missing: number; confidence: number; geometry: number; centerMismatch: number; colorUncertain: number;
  latency: number;
}>;

export type ScannerRuntimeCallbacksV1 = Readonly<{
  onStatus: (status: ScannerRuntimeStatusV1) => void;
  onFrame: (
    colors: readonly CubeDraftTokenV1[],
    points: readonly ScannerPointV1[]
  ) => void;
  onSnapshot: (snapshot: RecognizedSnapshot) => void;
  onPoseProgress: (acceptedSamples: number, requiredSamples: number) => void;
  onDiagnostics?: (diagnostics: ScanDiagnostics) => void;
  onFacingMode?: (frontFacing: boolean) => void;
  onPoseAccepted: (
    pose: ScanPoseNumberV1,
    faces: CanonicalPoseCaptureV1<CubeDraftTokenV1>
  ) => void;
  onFailure: (failure: ScannerRuntimeFailureV1) => void;
  onInitializationDiagnostic?: (
    diagnostic: ScannerInitializationDiagnosticV1
  ) => void;
  onMetrics?: (metrics: ScannerRuntimeMetricsV1) => void;
}>;

type RuntimeTimer = ReturnType<typeof globalThis.setTimeout>;

export class ScannerRuntimeV1 {
  private generation = 0;
  private startRequest = 0;
  private video: HTMLVideoElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private stream: MediaStream | null = null;
  private worker: Worker | null = null;
  private animationFrame: number | null = null;
  private modelTimer: RuntimeTimer | null = null;
  private inferenceTimer: RuntimeTimer | null = null;
  private modelReady = false;
  private inFlight = false;
  private activeRequestId = 0;
  private activePose: ScanPoseNumberV1 | null = null;
  private samples: ScanSample[] = [];
  private automatic = false;
  private poseEpoch = 0;
  private requestPoseEpoch = 0;
  private diagnostics = {missing:0, confidence:0, geometry:0, centerMismatch:0, colorUncertain:0, latency:0};
  private overlayColors: readonly CubeDraftTokenV1[] = [];
  private overlayPoints: readonly ScannerPointV1[] = [];
  private lastRecognition = -Infinity;
  private lastDispatch = -Infinity;
  private lastInferenceStart = -Infinity;
  private lastVideoTime = -Infinity;
  private callbacks: ScannerRuntimeCallbacksV1 | null = null;
  private cleanupPromise: Promise<void> | null = null;
  private initializationStartedAt: number | null = null;
  private workerConstructedAt: number | null = null;
  private visibilityHandler: (() => void) | null = null;
  private pageHideHandler: (() => void) | null = null;
  private metrics = this.emptyMetrics();

  private emptyMetrics(): {
    workerBootstrapDurationMs: number | null;
    workerStartedToSessionCreateStartMs: number | null;
    sessionCreateDurationMs: number | null;
    totalStartToModelReadyMs: number | null;
    inferenceStarted: number;
    inferenceCompleted: number;
    busySkips: number;
    maximumConcurrentInference: number;
    inferenceDurationsMs: number[];
    trackStopLatencyMs: number | null;
    cleanupDurationMs: number | null;
  } {
    return {
      workerBootstrapDurationMs: null,
      workerStartedToSessionCreateStartMs: null,
      sessionCreateDurationMs: null,
      totalStartToModelReadyMs: null,
      inferenceStarted: 0,
      inferenceCompleted: 0,
      busySkips: 0,
      maximumConcurrentInference: 0,
      inferenceDurationsMs: [],
      trackStopLatencyMs: null,
      cleanupDurationMs: null,
    };
  }

  getMetrics(): ScannerRuntimeMetricsV1 {
    return Object.freeze({
      ...this.metrics,
      inferenceDurationsMs: Object.freeze([...this.metrics.inferenceDurationsMs]),
    });
  }

  async start(
    video: HTMLVideoElement,
    canvas: HTMLCanvasElement,
    callbacks: ScannerRuntimeCallbacksV1,
    localModel?: ArrayBuffer
  ): Promise<void> {
    const previousCleanup = this.cleanup();
    const request = ++this.startRequest;
    await previousCleanup;
    if (request !== this.startRequest) return;
    this.cleanupPromise = null;
    const generation = ++this.generation;
    this.video = video;
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.metrics = this.emptyMetrics();
    this.diagnostics = {missing:0, confidence:0, geometry:0, centerMismatch:0, colorUncertain:0, latency:0};
    this.initializationStartedAt = performance.now();
    this.lastVideoTime = -Infinity;
    this.lastInferenceStart = -Infinity;
    this.workerConstructedAt = null;

    if (
      !globalThis.isSecureContext ||
      navigator.mediaDevices?.getUserMedia === undefined ||
      typeof Worker === "undefined" ||
      typeof createImageBitmap === "undefined" ||
      typeof OffscreenCanvas === "undefined"
    ) {
      this.fail(generation, "UNSUPPORTED_BROWSER");
      return;
    }

    this.attachLifecycleListeners(generation);
    callbacks.onStatus("PERMISSION");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
    } catch (error) {
      if (generation !== this.generation) return;
      const failure =
        error instanceof DOMException &&
        (error.name === "NotAllowedError" || error.name === "SecurityError")
          ? "CAMERA_DENIED"
          : "CAMERA_FAILED";
      this.fail(generation, failure);
      return;
    }

    if (generation !== this.generation) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }

    this.stream = stream;
    callbacks.onFacingMode?.(stream.getTracks().find(track => track.kind === "video")?.getSettings?.().facingMode === "user");
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      this.fail(generation, "CAMERA_FAILED");
      return;
    }
    if (generation !== this.generation) return;

    callbacks.onStatus("MODEL_LOADING");
    let worker: Worker;
    try {
      this.workerConstructedAt = performance.now();
      worker = new Worker(new URL("./scannerWorkerV1.ts", import.meta.url), {
        type: "module",
        name: "hca-cube-scanner-v1",
      });
    } catch {
      this.fail(generation, "MODEL_LOAD_FAILED");
      return;
    }
    this.worker = worker;
    worker.addEventListener("message", this.handleWorkerMessage);
    worker.addEventListener("error", this.handleWorkerTransportError);
    this.modelTimer = globalThis.setTimeout(() => {
      this.fail(generation, "MODEL_LOAD_TIMEOUT");
    }, SCANNER_RUNTIME_LIMITS_V1.modelLoadTimeoutMs);
    const message: ScannerWorkerInboundV1 = localModel
      ? { type: "LOAD_MODEL", generation, modelBytes: localModel }
      : { type: "LOAD_MODEL", generation, modelUrl: SCANNER_MODEL_V1.url };
    try {
      worker.postMessage(message);
    } catch {
      this.fail(generation, "MODEL_LOAD_FAILED");
      return;
    }
    this.drawFrame(generation);
  }

  beginPose(pose: ScanPoseNumberV1, automatic = false): boolean {
    if (!this.modelReady || this.worker === null) return false;
    this.activePose = pose;
    this.automatic = automatic;
    this.poseEpoch++;
    this.samples = [];
    this.overlayColors = [];
    this.overlayPoints = [];
    this.callbacks?.onPoseProgress(0, SCANNER_RUNTIME_LIMITS_V1.samplesPerPose);
    return true;
  }

  captureNow(displayed?: RecognizedSnapshot): boolean {
    const pose = this.activePose;
    if (pose === null) return false;
    if (displayed && (displayed.pose !== pose || displayed.generation !== this.generation ||
        displayed.epoch !== this.poseEpoch || performance.now() - displayed.at >= lifetimeMs)) return false;
    this.activePose = null;
    this.poseEpoch++;
    const mapped = displayed?.faces ?? capturePose(pose, []);
    this.samples = [];
    this.overlayColors = [];
    this.overlayPoints = [];
    this.callbacks?.onPoseAccepted(pose, mapped);
    return true;
  }

  private attachLifecycleListeners(generation: number): void {
    this.visibilityHandler = () => {
      if (document.visibilityState === "hidden") {
        this.fail(generation, "VISIBILITY_LOST");
      }
    };
    this.pageHideHandler = () => {
      void this.cleanup();
    };
    document.addEventListener("visibilitychange", this.visibilityHandler);
    window.addEventListener("pagehide", this.pageHideHandler, { once: true });
  }

  private drawFrame = (generation: number): void => {
    if (generation !== this.generation || this.video === null || this.canvas === null) {
      return;
    }

    const video = this.video;
    const canvas = this.canvas;
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      const size = Math.min(video.videoWidth, video.videoHeight);
      const sourceX = (video.videoWidth - size) / 2;
      const sourceY = (video.videoHeight - size) / 2;
      if (canvas.width !== 640) canvas.width = 640;
      if (canvas.height !== 640) canvas.height = 640;
      const context = canvas.getContext("2d");
      context?.drawImage(video, sourceX, sourceY, size, size, 0, 0, 640, 640);
      if (context !== null) this.drawOverlay(context);

      if (performance.now() - this.lastRecognition >= lifetimeMs && this.overlayPoints.length) {
        this.overlayPoints = [];
        this.overlayColors = [];
      }
      if (this.modelReady && this.activePose !== null) {
        const now = performance.now();
        if (this.inFlight) {
          this.metrics.busySkips += 1;
        } else if (
          video.currentTime !== this.lastVideoTime &&
          now - this.lastDispatch >= SCANNER_RUNTIME_LIMITS_V1.minimumInferenceIntervalMs
        ) {
          void this.startInference(generation, sourceX, sourceY, size);
        }
      }
    }

    this.animationFrame = requestAnimationFrame(() => this.drawFrame(generation));
  };

  private drawOverlay(context: CanvasRenderingContext2D): void {
    const colors: Readonly<Record<CubeDraftTokenV1, string>> = {
      U: "#ffffff",
      R: "#c83e3e",
      F: "#2f855a",
      D: "#f2c94c",
      L: "#dd7a16",
      B: "#2b6cb0",
      N: "#586775",
    };
    this.overlayPoints.forEach((point, index) => {
      const displayPoint = scannerPointToDisplayPointV1(point);
      context.beginPath();
      context.arc(
        displayPoint.x * 640,
        displayPoint.y * 640,
        7,
        0,
        Math.PI * 2
      );
      context.fillStyle = colors[this.overlayColors[index] ?? "N"];
      context.fill();
      context.lineWidth = 2;
      context.strokeStyle = "#17212b";
      context.stroke();
    });
  }

  private async startInference(
    generation: number,
    sourceX: number,
    sourceY: number,
    size: number
  ): Promise<void> {
    if (
      this.inFlight ||
      this.worker === null ||
      this.video === null ||
      this.activePose === null
    ) {
      return;
    }

    this.inFlight = true;
    this.lastInferenceStart = performance.now();
    this.lastVideoTime = this.video.currentTime;
    this.metrics.inferenceStarted += 1;
    this.metrics.maximumConcurrentInference = Math.max(
      this.metrics.maximumConcurrentInference,
      this.inFlight ? 1 : 0
    );
    const requestId = ++this.activeRequestId;
    const poseEpoch = this.poseEpoch;
    this.requestPoseEpoch = poseEpoch;

    try {
      const bitmap = await createImageBitmap(
        this.video,
        sourceX,
        sourceY,
        size,
        size,
        { resizeWidth: 640, resizeHeight: 640, resizeQuality: "medium" }
      );
      if (
        generation !== this.generation ||
        this.worker === null ||
        this.activePose === null || this.poseEpoch !== poseEpoch
      ) {
        if (generation === this.generation) this.inFlight = false;
        bitmap.close();
        return;
      }

      const message: ScannerWorkerInboundV1 = {
        type: "INFER",
        generation,
        requestId,
        bitmap,
      };
      this.inferenceTimer = globalThis.setTimeout(() => {
        this.fail(generation, "INFERENCE_TIMEOUT");
      }, SCANNER_RUNTIME_LIMITS_V1.inferenceTimeoutMs);
      // Bound actual dispatches even when resizing the previous frame took time.
      this.lastDispatch = performance.now();
      this.worker.postMessage(message, [bitmap]);
    } catch {
      if (generation === this.generation) {
        this.inFlight = false;
        this.fail(generation, "INFERENCE_FAILED");
      }
    }
  }

  private handleWorkerMessage = (event: MessageEvent<unknown>): void => {
    if (!isScannerWorkerOutboundV1(event.data)) return;
    const message: ScannerWorkerOutboundV1 = event.data;
    if (message.generation !== this.generation) return;

    if (message.type === "WORKER_STARTED") {
      const durationMs =
        this.workerConstructedAt === null
          ? 0
          : performance.now() - this.workerConstructedAt;
      this.metrics.workerBootstrapDurationMs = durationMs;
      this.callbacks?.onInitializationDiagnostic?.({
        stage: "WORKER_STARTED",
        workerBootstrapDurationMs: durationMs,
      });
      return;
    }
    if (message.type === "SESSION_CREATE_STARTED") {
      this.metrics.workerStartedToSessionCreateStartMs =
        message.workerStartedToSessionCreateStartMs;
      this.callbacks?.onInitializationDiagnostic?.({
        stage: "SESSION_CREATE_STARTED",
        workerStartedToSessionCreateStartMs:
          message.workerStartedToSessionCreateStartMs,
      });
      return;
    }
    if (message.type === "SESSION_CREATE_COMPLETED") {
      this.metrics.sessionCreateDurationMs = message.sessionCreateDurationMs;
      this.callbacks?.onInitializationDiagnostic?.({
        stage: "SESSION_CREATE_COMPLETED",
        sessionCreateDurationMs: message.sessionCreateDurationMs,
      });
      return;
    }
    if (message.type === "MODEL_READY") {
      const durationMs =
        this.initializationStartedAt === null
          ? 0
          : performance.now() - this.initializationStartedAt;
      this.metrics.totalStartToModelReadyMs = durationMs;
      this.callbacks?.onInitializationDiagnostic?.({
        stage: "MODEL_READY",
        totalStartToModelReadyMs: durationMs,
      });
      this.clearModelTimer();
      this.modelReady = true;
      this.callbacks?.onStatus("READY");
      return;
    }
    if (message.type === "WORKER_ERROR") {
      this.fail(
        message.generation,
        message.code === "MODEL_LOAD_FAILED"
          ? "MODEL_LOAD_FAILED"
          : "INFERENCE_FAILED"
      );
      return;
    }
    if (message.type === "DISPOSED") return;
    if (message.requestId !== this.activeRequestId) return;
    if (message.durationMs > SCANNER_RUNTIME_LIMITS_V1.inferenceTimeoutMs) {
      this.fail(message.generation, "INFERENCE_TIMEOUT");
      return;
    }

    this.clearInferenceTimer();
    this.inFlight = false;
    this.metrics.inferenceCompleted += 1;
    this.metrics.inferenceDurationsMs.push(message.durationMs);
    if (this.metrics.inferenceDurationsMs.length > 32) this.metrics.inferenceDurationsMs.shift();
    if (this.activePose === null || this.requestPoseEpoch !== this.poseEpoch) return;

    this.diagnostics.latency = Math.round(message.durationMs);
    const now = performance.now();
    this.samples = recentPoseSamples(this.samples, now);
    if (message.type === "NO_DETECTION") {
      this.countDiagnostic(message.cause ?? "missing");
    } else {
      this.callbacks?.onFrame(message.colors, message.points);
      this.lastRecognition = this.lastInferenceStart;
      this.overlayColors = message.colors;
      this.overlayPoints = message.points;
      const observed = observePose(this.activePose, message.colors);
      if (observed === "centerMismatch") this.countDiagnostic(observed);
      if (message.colors.includes("N")) this.countDiagnostic("colorUncertain");
      const sample = {at:this.lastInferenceStart, colors:message.colors};
      this.samples = recentPoseSamples([...this.samples, sample], now);
      const snapshot = {
        pose: this.activePose, generation: this.generation, epoch: this.poseEpoch, frame: message.requestId,
        at: sample.at, faces: capturePose(this.activePose, this.automatic ? this.samples : [sample]),
        observedCenters: [4,13,22].map(index => message.colors[index]).join(""),
        mismatch: observed === "centerMismatch",
      };
      this.callbacks?.onSnapshot(snapshot);
      if (this.automatic && this.samples.length === AUTOMATIC_CAPTURE_SAMPLES) {
        this.callbacks?.onDiagnostics?.({...this.diagnostics});
        this.captureNow(snapshot);
        return;
      }
    }
    this.callbacks?.onDiagnostics?.({...this.diagnostics});
    this.callbacks?.onPoseProgress(this.samples.length, SCANNER_RUNTIME_LIMITS_V1.samplesPerPose);

  };

  private countDiagnostic(reason: Exclude<keyof ScanDiagnostics, "latency">) {
    this.diagnostics[reason] = Math.min(9999,this.diagnostics[reason] + 1);
  }

  private handleWorkerTransportError = (event: Event): void => {
    if (event.currentTarget !== this.worker) return;
    this.fail(this.generation, "INFERENCE_FAILED");
  };

  private fail(generation: number, failure: ScannerRuntimeFailureV1): void {
    if (generation !== this.generation) return;
    this.callbacks?.onFailure(failure);
    void this.cleanup();
  }

  private clearModelTimer(): void {
    if (this.modelTimer !== null) globalThis.clearTimeout(this.modelTimer);
    this.modelTimer = null;
  }

  private clearInferenceTimer(): void {
    if (this.inferenceTimer !== null) globalThis.clearTimeout(this.inferenceTimer);
    this.inferenceTimer = null;
  }

  cleanup(): Promise<void> {
    // Cancel even a start() still waiting for the previous cleanup.
    this.startRequest += 1;
    if (this.cleanupPromise !== null) return this.cleanupPromise;
    const startedAt = performance.now();
    const disposedGeneration = this.generation;
    const wasModelReady = this.modelReady;
    this.generation += 1;
    this.activePose = null;
    this.samples = [];
    this.overlayColors = [];
    this.overlayPoints = [];
    this.modelReady = false;
    this.inFlight = false;
    this.initializationStartedAt = null;
    this.workerConstructedAt = null;
    this.clearModelTimer();
    this.clearInferenceTimer();

    if (this.animationFrame !== null) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = null;
    if (this.visibilityHandler !== null) {
      document.removeEventListener("visibilitychange", this.visibilityHandler);
    }
    if (this.pageHideHandler !== null) {
      window.removeEventListener("pagehide", this.pageHideHandler);
    }
    this.visibilityHandler = null;
    this.pageHideHandler = null;

    const stream = this.stream;
    this.stream = null;
    const stopStartedAt = performance.now();
    if (stream !== null) {
      for (const track of stream.getTracks()) track.stop();
    }
    this.metrics.trackStopLatencyMs = performance.now() - stopStartedAt;
    if (this.video !== null) this.video.srcObject = null;
    this.video = null;
    this.canvas = null;

    const worker = this.worker;
    this.worker = null;
    this.cleanupPromise = new Promise<void>((resolve) => {
      if (worker === null) {
        resolve();
        return;
      }

      // LOAD_MODEL may be waiting on a stalled network request. DISPOSE is
      // serialized behind that request in the worker; terminate immediately.
      if (!wasModelReady) {
        worker.removeEventListener("message", this.handleWorkerMessage);
        worker.removeEventListener("error", this.handleWorkerTransportError);
        worker.terminate();
        resolve();
        return;
      }

      let settled = false;
      let releaseTimer: RuntimeTimer | null = null;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (releaseTimer !== null) globalThis.clearTimeout(releaseTimer);
        worker.removeEventListener("message", onDisposed);
        worker.removeEventListener("message", this.handleWorkerMessage);
        worker.removeEventListener("error", this.handleWorkerTransportError);
        worker.terminate();
        resolve();
      };
      const onDisposed = (event: MessageEvent<unknown>) => {
        if (
          isScannerWorkerOutboundV1(event.data) &&
          event.data.type === "DISPOSED" &&
          event.data.generation === disposedGeneration
        ) {
          finish();
        }
      };
      worker.addEventListener("message", onDisposed);
      const message: ScannerWorkerInboundV1 = {
        type: "DISPOSE",
        generation: disposedGeneration,
      };
      releaseTimer = globalThis.setTimeout(
        finish,
        SCANNER_RUNTIME_LIMITS_V1.cleanupReleaseBudgetMs
      );
      try {
        worker.postMessage(message);
      } catch {
        finish();
      }
    }).finally(() => {
      this.metrics.cleanupDurationMs = performance.now() - startedAt;
      this.callbacks?.onMetrics?.(this.getMetrics());
    });

    return this.cleanupPromise;
  }
}
