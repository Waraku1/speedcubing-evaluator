"use client";
import { isMessageKey } from "@/lib/i18n/messages";
import { QuickGuide } from "@/components/help/QuickGuide";
import { scannerModelBundled, SCANNER_MODEL_V1, verifyLocalScannerModel } from "@/lib/release/scannerAsset";
import { Text, useLocale } from "@/components/i18n/Locale";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import {
  SCANNER_RUNTIME_LIMITS_V1,
  ScannerRuntimeV1,
  type ScanDiagnostics,
} from "../../lib/detect/scannerRuntimeV1";
import {
  type CanonicalPoseCaptureV1,
  type ScanPoseNumberV1,
} from "../../lib/detect/scanPoseV1";
import { COLORS } from "../cube/CubeNet";
import { capturePose, lifetimeMs, reviewCapture, type RecognizedSnapshot } from "@/lib/detect/scannerCaptureV1";
import { scannerReturnPath, scannerReturnStorageKey } from "@/lib/ui/scannerReturn";
import type { CubeDraftTokenV1, CubeDraftV1 } from "../../lib/ui/cubeDraftV1";
import {
  SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1,
  createScannerDraftHandoffV1,
  serializeScannerDraftHandoffV1,
} from "../../lib/ui/scannerDraftHandoffV1";
import { CameraViewport } from "./CameraViewport";
import { ScanReview } from "./ScanReview";
import { ScannerLauncher } from "./ScannerLauncher";
import { ScannerStatus } from "./ScannerStatus";
import styles from "./scanner.module.css";

export type ScannerStateV1 =
  | "IDLE"
  | "PERMISSION"
  | "MODEL_LOADING"
  | "READY"
  | "SCANNING_POSE_1"
  | "SCANNING_POSE_2"
  | "REVIEW"
  | "ERROR"
  | "CANCELLED";

export function ScannerController({ returnId }: { returnId?: string }) {
  const { t: localize } = useLocale();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const runtimeRef = useRef<ScannerRuntimeV1 | null>(null);
  const captures = useRef<Partial<Record<ScanPoseNumberV1,CanonicalPoseCaptureV1<CubeDraftTokenV1>>>>({});
  const finishing = useRef(false);
  const nextPoseRef = useRef<ScanPoseNumberV1>(1);
  const handoffInFlightRef = useRef(false);
  const leavingRef = useRef(false);
  const retryRef = useRef<HTMLButtonElement | null>(null);
  const [state, setState] = useState<ScannerStateV1>("IDLE");
  const [message, setMessage] = useState<string>(
    "copy.scanInitial"
  );
  const [nextPose, setNextPose] = useState<ScanPoseNumberV1>(1);
  const [acceptedSamples, setAcceptedSamples] = useState(0);
  const [reviewDraft, setReviewDraft] = useState<CubeDraftV1 | null>(null);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [diagnostics,setDiagnostics] = useState<ScanDiagnostics>();
  const [mismatches,setMismatches] = useState<ScanPoseNumberV1[]>([]);
  const [automatic, setAutomatic] = useState(false);
  const [snapshot, setSnapshot] = useState<RecognizedSnapshot>();
  const [expired, setExpired] = useState<RecognizedSnapshot>();
  const [confirmed, setConfirmed] = useState(false);
  const [localModel, setLocalModel] = useState<ArrayBuffer>();
  const [modelStatus, setModelStatus] = useState<"empty"|"checking"|"ready"|"invalid">("empty");
  const modelRequest = useRef(0);

  async function chooseModel(file?: File): Promise<void> {
    const request = ++modelRequest.current;
    setLocalModel(undefined);
    if (!file) { setModelStatus("empty"); return; }
    setModelStatus("checking");
    try {
      if (file.size !== SCANNER_MODEL_V1.bytes) throw new Error("size");
      const bytes = await file.arrayBuffer();
      if (!(await verifyLocalScannerModel(bytes))) throw new Error("digest");
      if (request !== modelRequest.current || leavingRef.current) return;
      setLocalModel(bytes);
      setModelStatus("ready");
    } catch {
      if (request === modelRequest.current && !leavingRef.current) setModelStatus("invalid");
    }
  }
  useEffect(() => {
    if (!snapshot) return;
    const timer = setTimeout(() => setExpired(snapshot), Math.max(0, snapshot.at + lifetimeMs - performance.now()));
    return () => clearTimeout(timer);
  }, [snapshot]);
  const stale = snapshot && snapshot === expired;
  const displayed = stale ? undefined : snapshot;
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    leavingRef.current = false;
    const leave = () => {
      leavingRef.current = true;
      modelRequest.current++;
      void runtimeRef.current?.cleanup();
    };
    window.addEventListener("aes:scanner-exit", leave);
    return () => {
      window.removeEventListener("aes:scanner-exit", leave);
      leave();
    };
  }, []);

  useEffect(() => {
    if (!leavingRef.current && (state === "ERROR" || state === "CANCELLED")) {
      retryRef.current?.focus();
    }
  }, [state]);

  function runtime(): ScannerRuntimeV1 {
    runtimeRef.current ??= new ScannerRuntimeV1();
    return runtimeRef.current;
  }

  function startScanner(retake?: ScanPoseNumberV1): void {
    if (leavingRef.current || videoRef.current === null || canvasRef.current === null || (!scannerModelBundled && !localModel)) return;
    if (retake) delete captures.current[retake];
    else captures.current = {};
    setMismatches(previous => retake ? previous.filter(pose => pose !== retake) : []);
    nextPoseRef.current = retake ?? 1;
    setNextPose(retake ?? 1);
    setSnapshot(undefined);
    setDiagnostics(undefined);
    setReviewDraft(null);
    setAcceptedSamples(0);
    setStorageError(null);
    setState("PERMISSION");
    setMessage("copy.permission");

    void runtime().start(videoRef.current, canvasRef.current, {
      onStatus: (status) => {
        if (status === "PERMISSION") {
          setState("PERMISSION");
          setMessage("copy.permission");
        } else if (status === "MODEL_LOADING") {
          setState("MODEL_LOADING");
          setMessage("copy.loadingModel");
        } else {
          setState("READY");
          setMessage(nextPoseRef.current === 1 ? "copy.pose1" : "copy.pose2");
        }
      },
      onFrame: () => undefined,
      onSnapshot: next => {
        setSnapshot(next);
        if (next.mismatch) setMismatches(previous => previous.includes(next.pose) ? previous : [...previous,next.pose]);
      },
      onPoseProgress: (count) => setAcceptedSamples(count),
      onDiagnostics: setDiagnostics,
      onFacingMode: setMirrored,
      onPoseAccepted: (pose, faces) => {
        captures.current[pose] = faces;
        if (finishing.current) return;
        if (pose === 2 || captures.current[2]) { finishReview(); return; }
        nextPoseRef.current = 2;
        setNextPose(2);
        setAcceptedSamples(0);
        setState("READY");
        setMessage("copy.pose2");
      },
      onFailure: (failure) => {
        setState("ERROR");
        setMessage(
          failure === "UNSUPPORTED_BROWSER" && !window.isSecureContext
            ? "copy.scannerSecure"
            : `copy.scanner.${failure}`
        );
      },
      onInitializationDiagnostic: (diagnostic) => {
        console.info(
          "AES_SCANNER_INIT_DIAGNOSTIC",
          JSON.stringify(diagnostic)
        );
      },
    }, scannerModelBundled ? undefined : localModel);
  }

  function beginPose(): void {
    const pose = nextPoseRef.current;
    if (!runtime().beginPose(pose, automatic)) return;
    setSnapshot(undefined);
    setConfirmed(false);
    setMismatches(previous => previous.filter(item => item !== pose));
    setAcceptedSamples(0);
    setState(pose === 1 ? "SCANNING_POSE_1" : "SCANNING_POSE_2");
    setMessage(
      pose === 1
        ? "copy.pose1Wait"
        : "copy.pose2Wait"
    );
  }

  function finishReview(): void {
    finishing.current = true;
    const accepted = runtimeRef.current?.captureNow(displayed);
    finishing.current = false;
    if (isCapturing && !accepted) return;
    setReviewDraft(reviewCapture(captures.current));
    setState("REVIEW");
    setMessage("copy.reviewReady");
    void runtimeRef.current?.cleanup();
  }

  function cancelScanner(): void {
    void runtimeRef.current?.cleanup();
    setState("CANCELLED");
    setMessage("copy.scanCancelled");
  }

  function useReviewedDraft(draft: CubeDraftV1): void {
    if (handoffInFlightRef.current) return;

    let serializedHandoff: string;
    try {
      serializedHandoff = serializeScannerDraftHandoffV1(
        createScannerDraftHandoffV1(draft)
      );
    } catch {
      setStorageError(
        "copy.storageReview"
      );
      return;
    }

    handoffInFlightRef.current = true;
    setStorageError(null);
    setHandoffBusy(true);
    void (async () => {
      try {
        const scannerRuntime = runtimeRef.current;

        // Resolving cleanup is the runtime's release boundary: tracks, worker,
        // animation frame, timers, and lifecycle listeners have all been released.
        await scannerRuntime?.cleanup();
        if (leavingRef.current) return;
        window.sessionStorage.setItem(
          returnId ? scannerReturnStorageKey(returnId) : SCANNER_DRAFT_HANDOFF_STORAGE_KEY_V1,
          serializedHandoff
        );
        router.push(scannerReturnPath(returnId));
      } catch {
        if (leavingRef.current) return;
        handoffInFlightRef.current = false;
        setHandoffBusy(false);
        setStorageError(
          "copy.storageHandoff"
        );
      }
    })();
  }

  function display(value: string) {
    return isMessageKey(value) ? localize(value) : value;
  }
  const cameraActive = !["IDLE", "REVIEW", "ERROR", "CANCELLED"].includes(state);
  const canCapture = state === "READY";
  const isCapturing = state === "SCANNING_POSE_1" || state === "SCANNING_POSE_2";

  return (
    <div
      className={styles.scanner}
      data-accepted-samples={acceptedSamples}
      data-handoff-busy={handoffBusy}
      data-review-ready={reviewDraft !== null}
      data-scanner-state={state}
    >
      <nav aria-label={localize("ui.scannerNav")} className={styles.navigation}>
        <Link href="/solver" prefetch={false}><Text id="ui.manualEntryLink" /></Link>
        <QuickGuide topic="scanner" />
      </nav>

      {!scannerModelBundled && ["IDLE","ERROR","CANCELLED"].includes(state) && (
        <section className={styles.launcher} aria-labelledby="local-model-title">
          <h2 id="local-model-title">Local model</h2>
          <p><Text id="release.scannerLocalModel" /></p>
          <label className={styles.modelFile}>
            <span><Text id="scan.chooseModel" /></span>
            <input type="file" accept=".onnx" onChange={event => void chooseModel(event.currentTarget.files?.[0])} />
          </label>
          <p role="status" data-model-status={modelStatus}><Text id={`scan.model.${modelStatus}`} /></p>
        </section>
      )}
      {state === "IDLE" ? (
        <ScannerLauncher disabled={!scannerModelBundled && !localModel} onStart={() => startScanner()} />
      ) : null}

      {state === "REVIEW" && reviewDraft !== null ? (
        <ScanReview
          busy={handoffBusy}
          mismatch={mismatches.length > 0}
          initialDraft={reviewDraft}
          onCancel={cancelScanner}
          onUseDraft={useReviewedDraft}
          onRetake={startScanner}
          storageError={storageError === null ? null : display(storageError)}
        />
      ) : (
        <>
          <CameraViewport
            active={cameraActive}
            canvasRef={canvasRef}
            pose={nextPose}
            mirrored={mirrored}
            onMirror={setMirrored}
            videoRef={videoRef}
          />
          {canCapture && <label className={styles.auto}>
            <input type="checkbox" checked={automatic} onChange={event => setAutomatic(event.target.checked)} />
            Auto capture · 3
          </label>}
          {isCapturing && <section className={styles.snapshot} data-frame={displayed?.frame}
            data-at={displayed?.at} data-generation={displayed?.generation} data-pose={nextPose}>
            <h2>Pose {nextPose} · {automatic ? "Consensus" : "Snapshot"}</h2>
            <div className={styles.faces}>
              {Object.entries(displayed?.faces ?? capturePose(nextPose, [])).map(([face, tokens]) =>
                <div key={face}><strong>{face}</strong><div className={styles.tiles} data-face={face} data-colors={tokens.join("")}>
                  {tokens.map((color,index) => <span key={index} data-center={index === 4}
                    style={{background:COLORS[color]}} aria-label={face + (index + 1) + " " + color}>
                    {color === "N" ? "?" : index === 4 ? <b>{face}</b> : null}</span>)}
                </div></div>)}
            </div>
            <p><Text id="scan.assigned" /> {displayed?.observedCenters ?? "—"}</p>
            {stale && <p role="alert"><Text id="scan.expired" /></p>}
            {!snapshot && <p><Text id="scan.none" /></p>}
            {displayed?.mismatch && <label className={styles.auto}>
              <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
              <Text id="scan.confirm" />
            </label>}
          </section>}
          <ScannerStatus
            acceptedSamples={acceptedSamples}
            message={display(message)}
            automatic={automatic}
            requiredSamples={SCANNER_RUNTIME_LIMITS_V1.samplesPerPose}
            diagnostics={diagnostics}
            state={state}
          />
          <div className={styles.actions}>
            {canCapture ? (
              <button
                className={styles.primaryButton}
                onClick={beginPose}
                type="button"
              ><Text id="ui.capturePose" />{" "}{nextPose}
              </button>
            ) : null}
            {isCapturing && <>
              <button type="button" className={styles.primaryButton} onClick={() => runtimeRef.current?.captureNow(displayed)}>Capture now</button>
              <button type="button" className={styles.secondaryButton} onClick={beginPose}>Retake pose</button>
            </>}
            {state !== "CANCELLED" &&
              <button type="button" className={styles.secondaryButton} onClick={finishReview}>Finish &amp; review</button>}
            {state === "ERROR" || state === "CANCELLED" ? (
              <button
                className={styles.primaryButton}
                onClick={() => startScanner()}
                disabled={!scannerModelBundled && !localModel}
                ref={retryRef}
                type="button"
              ><Text id="ui.retryCamera" /></button>
            ) : null}
            {state !== "IDLE" && state !== "CANCELLED" ? (
              <button
                className={styles.secondaryButton}
                onClick={cancelScanner}
                type="button"
              ><Text id="ui.cancelScan" /></button>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
