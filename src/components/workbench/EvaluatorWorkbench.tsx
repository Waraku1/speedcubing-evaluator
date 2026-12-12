"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import Link from "next/link";
import { useEffect, useReducer, useRef, useState } from "react";

import {
  evaluateCube,
  evaluationDocument,
  normalizeUiEvaluateErrorV1,
  type EvaluateCubeOperationV1,
} from "../../lib/ui/evaluateCube";
import {
  serializeCubeDraftV1,
  type CubeDraftTokenV1,
} from "../../lib/ui/cubeDraftV1";
import {
  createInitialWorkbenchStateV1,
  workbenchReducerV1,
} from "../../lib/ui/workbenchStateV1";
import { scannerAvailable } from "@/lib/release/scannerAsset";
import { recordSearch } from "@/lib/local-library/storage";
import { evaluateLocally } from "@/lib/local-compute/evaluateClient";
import { consumeScannerDraftHandoffV1 } from "../../lib/ui/scannerDraftHandoffV1";
import { EvaluationResultPanel } from "../results/EvaluationResultPanel";
import { LocalSave } from "@/components/library/LocalSave";
import { newAnalysisRecord } from "@/lib/local-library/records";
import { SaveAnalysisControls } from "../saved/SaveAnalysisControls";
import { CubeInputPanel } from "./CubeInputPanel";
import styles from "./workbench.module.css";

type ActiveOperation = Readonly<{
  epoch: number;
  operation: EvaluateCubeOperationV1;
}>;

export function EvaluatorWorkbench({ allowServerComputation }: { allowServerComputation: boolean }) {
  const { t: localize } = useLocale();
  const [state, dispatch] = useReducer(
    workbenchReducerV1,
    undefined,
    createInitialWorkbenchStateV1
  );
  const [serverMode, setServerMode] = useState(false);
  const operationRef = useRef<ActiveOperation | null>(null);
  const epochRef = useRef(0);
  const validationRef = useRef<HTMLDivElement | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const resultRef = useRef<HTMLHeadingElement | null>(null);
  const runRef = useRef<HTMLButtonElement | null>(null);
  const submitting = state.phase === "SUBMITTING";
  const ready = state.validation.state === "READY";

  useEffect(() => {
    return () => {
      const active = operationRef.current;
      operationRef.current = null;

      if (active !== null) {
        epochRef.current = Math.max(epochRef.current, active.epoch) + 1;
        active.operation.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (state.phase === "SUCCESS") {
      resultRef.current?.focus();
    } else if (state.phase === "ERROR") {
      switch (state.error?.focus) {
        case "CUBE_VALIDATION":
          validationRef.current?.focus();
          break;
        case "RUN_BUTTON":
          runRef.current?.focus();
          break;
        case "ERROR_SUMMARY":
          errorRef.current?.focus();
          break;
      }
    } else if (state.phase === "CANCELLED") {
      runRef.current?.focus();
    }
  }, [state.error?.focus, state.phase]);

  function focusSticker(index: number): void {
    const sticker = document.querySelector<HTMLButtonElement>(
      `[data-sticker-index="${index}"]`
    );
    sticker?.focus();
  }

  useEffect(() => {
    const draft = consumeScannerDraftHandoffV1(window.sessionStorage);
    if (draft === null) return;

    window.setTimeout(() => {
      dispatch({ type: "IMPORT_SCANNER_DRAFT", draft });
      window.setTimeout(() => focusSticker(0), 0);
    }, 0);
  }, []);

  function focusValidationProblem(): void {
    const index = state.validation.firstProblemIndex;
    validationRef.current?.focus();
    if (index !== null) {
      dispatch({ type: "SET_ACTIVE_STICKER", index });
      window.setTimeout(() => focusSticker(index), 0);
    }
  }

  function confirmDraftReplacement(action: "example" | "reset"): boolean {
    if (state.draftRevision === 0) {
      return true;
    }

    const description = action === "example" ? "load the solved example" : "reset the cube";
    return window.confirm(
      `Your current draft will be replaced. Continue and ${description}?`
    );
  }

  function handleRun(): void {
    if (operationRef.current !== null) {
      return;
    }

    if (!ready) {
      focusValidationProblem();
      return;
    }

    const epoch = Math.max(epochRef.current, state.requestEpoch) + 1;
    epochRef.current = epoch;
    const started = performance.now();
    const facelets = serializeCubeDraftV1(state.draft);
    const operation = allowServerComputation && serverMode ? evaluateCube({facelets}) : evaluateLocally(facelets);
    operationRef.current = { epoch, operation };
    dispatch({ type: "BEGIN_SUBMIT", epoch });

    void operation.result.then(
      (result) => {
        if (operationRef.current?.epoch !== epoch) {
          return;
        }
        operationRef.current = null;
        dispatch({ type: "RECEIVE_SUCCESS", epoch, result });
        void recordSearch({method:"evaluate", stage:"complete", status:"verified",
          verifiedCount:1, elapsedMs:performance.now() - started}).catch(() => {});
      },
      (error: unknown) => {
        if (operationRef.current?.epoch !== epoch) {
          return;
        }
        operationRef.current = null;
        dispatch({
          type: "RECEIVE_ERROR",
          epoch,
          error: normalizeUiEvaluateErrorV1(error),
        });
      }
    );
  }

  function handleCancel(): void {
    const active = operationRef.current;
    if (active === null) {
      return;
    }

    operationRef.current = null;
    active.operation.cancel();
    dispatch({ type: "CANCEL", epoch: active.epoch });
  }

  function liveMessage(): string {
    switch (state.phase) {
      case "SUBMITTING":
        return "Solving and generating Demand";
      case "SUCCESS":
        return "Evaluation result ready";
      case "ERROR":
        // The visible error summary owns the assertive announcement.
        return "";
      case "CANCELLED":
        return "Request cancelled. Cube draft preserved.";
      default:
        return state.acquisitionMessage ?? state.validation.message;
    }
  }

  return (
    <div
      className={styles.workbench}
      data-has-result={state.phase === "SUCCESS"}
      data-phase={state.phase}
    >
      <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">
        {liveMessage()}
      </p>

      <section aria-label={localize("ui.stateInput")} className={styles.inputComposition}>
        <CubeInputPanel
        activeStickerIndex={state.activeStickerIndex}
        disabled={submitting}
        draft={state.draft}
        onActivateSticker={(index) =>
          dispatch({ type: "SET_ACTIVE_STICKER", index })
        }
        onEditSticker={(index, token) =>
          dispatch({ type: "EDIT_STICKER", index, token })
        }
        onFocusProblem={focusValidationProblem}
        onSelectToken={(token: CubeDraftTokenV1) =>
          dispatch({ type: "SELECT_TOKEN", token })
        }
        selectedToken={state.selectedToken}
        validation={state.validation}
        validationRef={validationRef}
        />

        {scannerAvailable && <section aria-labelledby="acquisition-heading" className={styles.acquisitionPanel}>
          <div>
            <p className={styles.stepLabel}><Text id="ui.optionalInput" /></p>
            <h2 id="acquisition-heading"><Text id="ui.cameraDraft" /></h2>
            <p><Text id="ui.cameraDraftNote" /></p>
          </div>
          <Link className={styles.scannerLink} href="/detect" prefetch={false}><Text id="ui.openCamera" /></Link>
        </section>}

        <section aria-labelledby="submit-heading" className={styles.actionPanel}>
        <div className={styles.sectionHeading}>
          <div>
            <p className={styles.stepLabel}><Text id="ui.stepTwo" /></p>
            <h2 id="submit-heading"><Text id={serverMode ? "ui.serverAnalysis" : "local.analysisHeading"} /></h2>
          </div>
        </div>
        <p className={styles.sectionIntro}><Text id={serverMode ? "ui.serverAnalysisNote" : "local.analysisIntro"} /></p>
        {allowServerComputation
          ? <label><input type="checkbox" disabled={submitting} checked={serverMode}
              onChange={event => setServerMode(event.target.checked)} /> <Text id="local.serverCompatibility" /></label>
          : <p className={styles.sectionIntro}><Text id="release.computeDisabled" /></p>}

        <div className={styles.utilityActions}>
          {ready && !submitting && (
            <Link className={styles.secondaryButton} href={{
              pathname: "/solver",
              query: { facelets: serializeCubeDraftV1(state.draft) },
            }}><Text id="ui.cubeToSolver" /></Link>
          )}
          <button
            className={styles.secondaryButton}
            disabled={submitting}
            onClick={() => {
              if (confirmDraftReplacement("example")) {
                dispatch({ type: "LOAD_SOLVED" });
              }
            }}
            type="button"
          ><Text id="ui.loadSolved" /></button>
          <button
            className={styles.secondaryButton}
            disabled={submitting}
            onClick={() => {
              if (confirmDraftReplacement("reset")) {
                dispatch({ type: "RESET" });
              }
            }}
            type="button"
          ><Text id="ui.resetCube" /></button>
        </div>
        <p className={styles.exampleNote}><Text id="ui.exampleNote" /></p>

        <div className={styles.submitActions}>
          <button
            className={styles.primaryButton}
            disabled={!ready || submitting}
            onClick={handleRun}
            ref={runRef}
            type="button"
          ><Text id="ui.runEvaluation" /></button>
          {submitting ? (
            <button
              className={styles.cancelButton}
              onClick={handleCancel}
              type="button"
            ><Text id="ui.cancelRequest" /></button>
          ) : null}
        </div>

        {submitting ? (
          <div className={styles.requestStatus} data-testid="request-status">
            <span aria-hidden="true" className={styles.statusMarker} />
            <div>
              <strong><Text id="ui.generatingDemand" /></strong>
              <p><Text id="ui.activeRequestNote" /></p>
            </div>
          </div>
        ) : null}

        {state.phase === "CANCELLED" ? (
          <div className={styles.cancelledStatus} data-testid="cancelled-status">
            <strong><Text id="ui.requestCancelled" /></strong>
            <p><Text id="ui.readyAfterCancel" /></p>
          </div>
        ) : null}

        {state.phase === "ERROR" && state.error !== null ? (
          <div
            className={styles.errorSummary}
            data-testid="error-summary"
            ref={errorRef}
            role="alert"
            tabIndex={-1}
          >
            <p className={styles.errorCode}>{state.error.code}</p>
            <h3>{state.error.title}</h3>
            <p>{state.error.explanation}</p>
            <p><Text id="ui.draftPreserved" /></p>
            {state.error.requestId !== undefined ? (
              <p><Text id="ui.supportId" />{" "}
                <span className="mono">{state.error.requestId}</span>
              </p>
            ) : null}
            {state.error.retryable ? (
              <button
                className={styles.secondaryButton}
                onClick={handleRun}
                type="button"
              ><Text id="ui.tryAgain" /></button>
            ) : null}
          </div>
        ) : null}
        </section>
      </section>

      {state.phase === "SUCCESS" && state.result !== null ? (
        <div>
          <EvaluationResultPanel
            facelets={serializeCubeDraftV1(state.draft)}
            onSelectTraceRecord={(recordId) =>
              dispatch({ type: "SELECT_TRACE_RECORD", recordId })
            }
            onTraceExpandedChange={(expanded) =>
              dispatch({ type: "SET_RESULT_DETAILS", expanded })
            }
            onTracePageChange={(page) =>
              dispatch({ type: "SET_TRACE_PAGE", page })
            }
            ref={resultRef}
            result={state.result}
            selectedTraceRecordId={state.selectedTraceRecordId}
            traceExpanded={state.resultDetailsExpanded}
            tracePage={state.tracePage}
          />
          <LocalSave key={state.result.requestId} label="local.saveAnalysis" create={() => {
            const result = state.result!;
            return newAnalysisRecord(serializeCubeDraftV1(state.draft), evaluationDocument(result), "DomainDemandV1",
              result.requestId.startsWith("browser-") ? "browser" : "server-compatibility");
          }} />
          {allowServerComputation && <details><summary><Text id="local.saveAccount" /></summary>
            <SaveAnalysisControls facelets={serializeCubeDraftV1(state.draft)} />
          </details>}
        </div>
      ) : null}
    </div>
  );
}
