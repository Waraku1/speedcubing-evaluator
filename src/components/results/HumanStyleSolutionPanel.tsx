"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import { useEffect, useRef, useState } from "react";

import type {
  CFOPPhaseResultV1,
  CFOPResultV1,
} from "../../types/cfop-v1";
import type {
  CFOPAlternativeV1,
  CFOPAlternativesResultV1,
} from "../../types/cfop-alternatives-v1";
import {
  normalizeUiCFOPErrorV1,
  type CFOPCubeOperationV1,
  type UiCFOPPublicErrorV1,
} from "../../lib/ui/cfopCube";
import {
  type CFOPAlternativesOperationV1,
} from "../../lib/ui/cfopAlternativesCube";
import { requestLocalCFOP, requestLocalAlternatives } from "@/lib/local-compute/cfopClient";
import { canonicalCandidate } from "@/app/solver/cfop-playback";
import { LocalSave } from "@/components/library/LocalSave";
import { newSolutionRecord } from "@/lib/local-library/records";
import { SaveProcedureControls } from "../procedures/SaveProcedureControls";
import styles from "./results.module.css";

type HumanStyleSolutionPanelProps = Readonly<{
  facelets: string;
}>;

type CommittedResult = Readonly<{
  requestId: string;
  result: CFOPResultV1;
}>;

type ComparisonView = "FULL" | "CROSS" | "F2L" | "OLL" | "PLL";

const COMPARISON_VIEWS: readonly ComparisonView[] = [
  "FULL",
  "CROSS",
  "F2L",
  "OLL",
  "PLL",
];

const STRATEGY_LABELS = Object.freeze({
  DEFAULT: "Current deterministic pipeline",
  CROSS_VARIANT: "Different verified Cross path",
  F2L_FIRST_SLOT: "Different verified first F2L slot",
});

function MoveSequence({ moves }: Readonly<{ moves: readonly string[] }>) {
  return <span className="mono">{moves.join(" ") || <Text id="ui.noMovesRequired" />}</span>;
}

function AlternativePhaseView({
  alternative,
  view,
}: Readonly<{
  alternative: CFOPAlternativeV1;
  view: ComparisonView;
}>) {
  if (view === "FULL") {
    return (
      <>
        <dl className={styles.comparisonMetrics}>
          <div><dt><Text id="ui.totalHtm" /></dt><dd>{alternative.solution.htm}</dd></div>
          <div><dt><Text id="ui.totalQtm" /></dt><dd>{alternative.solution.qtm}</dd></div>
        </dl>
        <p className={styles.phaseMetrics}>
          Cross {alternative.phases.cross.htm} HTM · F2L {alternative.phases.f2l.htm} HTM ·
          OLL {alternative.phases.oll.htm} HTM · PLL {alternative.phases.pll.htm} HTM
        </p>
        <p><strong><Text id="ui.completeMoves" /></strong></p>
        <p><MoveSequence moves={alternative.solution.moves} /></p>
      </>
    );
  }

  if (view === "F2L") {
    const phase = alternative.phases.f2l;
    return (
      <>
        <p><strong><Text id="ui.f2lMoves" /></strong></p>
        <p><MoveSequence moves={phase.moves} /></p>
        <p className={styles.phaseMetrics}>HTM {phase.htm} · QTM {phase.qtm}</p>
        <p><strong><Text id="ui.solvedOrderField" /></strong> {phase.solvedOrder.join(" → ") || <Text id="ui.alreadySolved" />}</p>
        {phase.stages.length === 0 ? (
          <p><Text id="ui.noF2lStages" /></p>
        ) : (
          <ol className={styles.comparisonStages}>
            {phase.stages.map((stage, index) => (
              <li key={`${alternative.ordinal}:${stage.slot}:${index}`}>
                <strong>{stage.slot}{" "}<Text id="ui.slotLabel" /></strong>
                <p><MoveSequence moves={stage.moves} /></p>
                <p><Text id="ui.macroIds" />{" "}{stage.macroIds.join(" → ") || <Text id="ui.none" />}</p>
                <p className={styles.phaseMetrics}>HTM {stage.htm} · QTM {stage.qtm}</p>
              </li>
            ))}
          </ol>
        )}
      </>
    );
  }

  if (view === "CROSS") {
    const phase = alternative.phases.cross;
    return (
      <>
        <p><strong><Text id="ui.crossMoves" /></strong></p>
        <p><MoveSequence moves={phase.moves} /></p>
        <p className={styles.phaseMetrics}>HTM {phase.htm} · QTM {phase.qtm}</p>
      </>
    );
  }

  const phase = view === "OLL"
    ? alternative.phases.oll
    : alternative.phases.pll;

  return (
    <>
      <p><strong>{view}{" "}<Text id="ui.moves" /></strong></p>
      <p><MoveSequence moves={phase.moves} /></p>
      <p className={styles.phaseMetrics}>HTM {phase.htm} · QTM {phase.qtm}</p>
      <dl className={styles.technicalList}>
        <div><dt><Text id="ui.caseId" /></dt><dd>{phase.caseId}</dd></div>
        <div>
          <dt><Text id="ui.algorithmIds" /></dt>
          <dd>{phase.algorithmIds.join(" → ") || <Text id="ui.none" />}</dd>
        </div>
      </dl>
    </>
  );
}

function AlternativesComparison({
  facelets,
  result,
}: Readonly<{ facelets: string; result: CFOPAlternativesResultV1 }>) {
  const { t: localize } = useLocale();
  const [view, setView] = useState<ComparisonView>("FULL");

  return (
    <section aria-labelledby="cfop-alternatives-heading" className={styles.comparisonPanel}>
      <h4 id="cfop-alternatives-heading"><Text id="ui.verifiedAlternatives" /></h4>
      <p className={styles.supportingCopy}><Text id="ui.alternativesScope" /></p>
      <div
        aria-label={localize("ui.comparisonPhase")}
        className={styles.comparisonSelector}
        role="group"
      >
        {COMPARISON_VIEWS.map((candidateView) => (
          <button
            aria-pressed={view === candidateView}
            key={candidateView}
            onClick={() => setView(candidateView)}
            type="button"
          >
            {candidateView === "FULL"
              ? <Text id="ui.fullCompare" />
              : candidateView === "CROSS"
                ? "Cross"
                : candidateView}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="sr-only"><Text id="ui.showing" />{" "}{view === "FULL" ? <Text id="ui.fullCompare" /> : view}{" "}<Text id="ui.comparison" /></p>
      <div className={styles.comparisonGrid} data-testid="cfop-alternatives-result">
        {result.alternatives.map((alternative) => (
          <article className={styles.comparisonCard} key={alternative.ordinal}>
            <h5>
              {alternative.ordinal === 1
                ? <Text id="ui.solverResult" />
                : `Alternative ${alternative.ordinal}`}
            </h5>
            <p className={styles.strategyLabel}><Text id="ui.candidate" />{" "}{alternative.ordinal}{" "}<Text id="ui.generationStrategy" />{" "}{STRATEGY_LABELS[alternative.strategy]}
            </p>
            <AlternativePhaseView alternative={alternative} view={view} />
            {view === "FULL" && <>
              <LocalSave label="release.localSolution" create={() =>
                newSolutionRecord(facelets, "pll", alternative.solution.moves, `CFOP candidate ${alternative.ordinal}`, "browser", alternative)} />
              <SaveProcedureControls
                facelets={facelets}
                moves={alternative.solution.moves}
                suggestedLabel={`CFOP candidate ${alternative.ordinal}`}
              />
            </>}
          </article>
        ))}
      </div>
      <p className={styles.comparisonSummary}><Text id="ui.generated" />{" "}{result.generatedCount}{" "}<Text id="ui.ofUpTo" />{" "}{result.requestedLimit}{" "}<Text id="ui.requestPaths" /></p>
    </section>
  );
}

function PhaseMoves({ phase }: Readonly<{ phase: CFOPPhaseResultV1 }>) {
  return (
    <div className={styles.cfopPhase}>
      <div className={styles.headingRow}>
        <h4>{phase.phase}</h4>
        <span aria-label={`${phase.phase} verification: Verified`} className={styles.verifiedBadge}>
          <span aria-hidden="true">✓</span>{" "}<Text id="ui.verified" /></span>
      </div>
      {phase.moves.length === 0 ? (
        <p className={styles.emptyPhase}><Text id="ui.noMovesRequired" /></p>
      ) : (
        <ol aria-label={`${phase.phase} moves`} className={styles.moveList}>
          {phase.moves.map((move, index) => (
            <li className={styles.moveToken} key={`${phase.phase}:${index}:${move}`}>
              <span className="sr-only"><Text id="ui.move" />{" "}{index + 1}: </span>
              {move}
            </li>
          ))}
        </ol>
      )}
      <p className={styles.phaseMetrics}>
        HTM {phase.htm} · QTM {phase.qtm}
      </p>
    </div>
  );
}

function CFOPResultContent({
  result,
  requestId,
}: Readonly<{ result: CFOPResultV1; requestId?: string }>) {
  return (
    <div className={styles.cfopResult}>
      <dl className={styles.compactMetrics}>
        <div>
          <dt><Text id="ui.totalHtm" /></dt>
          <dd>{result.solution.htm}</dd>
        </div>
        <div>
          <dt><Text id="ui.totalQtm" /></dt>
          <dd>{result.solution.qtm}</dd>
        </div>
      </dl>

      <div className={styles.cfopPhaseList}>
        <PhaseMoves phase={result.phases.cross} />
        <PhaseMoves phase={result.phases.f2l} />
        <PhaseMoves phase={result.phases.oll} />
        <PhaseMoves phase={result.phases.pll} />
      </div>

      <details className={styles.cfopDetails}>
        <summary><Text id="ui.f2lProvenance" /></summary>
        <dl className={styles.technicalList}>
          <div>
            <dt><Text id="ui.solvedOrder" /></dt>
            <dd>{result.phases.f2l.solvedOrder.join(" → ") || <Text id="ui.alreadySolved" />}</dd>
          </div>
          {result.phases.f2l.slots.map((slot) => (
            <div key={slot.slot}>
              <dt>{slot.slot}{" "}<Text id="ui.slotLabel" /></dt>
              <dd className="mono">{slot.moves.join(" ") || <Text id="ui.noMovesRequired" />}</dd>
            </div>
          ))}
          <div>
            <dt>Input mode</dt>
            <dd>{result.input.inputMode}</dd>
          </div>
          <div>
            <dt><Text id="ui.historyUsage" /></dt>
            <dd>{result.method.historyUsage}</dd>
          </div>
          {requestId === undefined ? null : (
            <div>
              <dt><Text id="ui.requestId" /></dt>
              <dd className="mono">{requestId}</dd>
            </div>
          )}
        </dl>
      </details>
    </div>
  );
}

export function SavedHumanStyleSolutionPanel({
  result,
}: Readonly<{ result?: CFOPResultV1 }>) {
  return (
    <section aria-labelledby="saved-cfop-heading" className={styles.section}>
      <p className={styles.sectionLabel}><Text id="ui.separateStoredCfop" /></p>
      <h3 id="saved-cfop-heading"><Text id="ui.humanCfopSnapshot" /></h3>
      <p className={styles.supportingCopy}><Text id="ui.cfopSnapshotSemantics" /></p>
      {result === undefined ? (
        <div className={styles.infoNote}><Text id="ui.cfopSnapshotMissing" /></div>
      ) : (
        <CFOPResultContent result={result} />
      )}
    </section>
  );
}

export function HumanStyleSolutionPanel({ facelets }: HumanStyleSolutionPanelProps) {
  const [status, setStatus] = useState<
    "IDLE" | "LOADING" | "SUCCESS" | "ERROR" | "CANCELLED"
  >("IDLE");
  const [committed, setCommitted] = useState<CommittedResult | null>(null);
  const [error, setError] = useState<UiCFOPPublicErrorV1 | null>(null);
  const [alternativesStatus, setAlternativesStatus] = useState<
    "IDLE" | "LOADING" | "SUCCESS" | "ERROR" | "CANCELLED"
  >("IDLE");
  const [alternatives, setAlternatives] =
    useState<CFOPAlternativesResultV1 | null>(null);
  const [alternativesError, setAlternativesError] =
    useState<UiCFOPPublicErrorV1 | null>(null);
  const operationRef = useRef<CFOPCubeOperationV1 | null>(null);
  const alternativesOperationRef = useRef<CFOPAlternativesOperationV1 | null>(null);
  const epochRef = useRef(0);
  const resultRef = useRef<HTMLHeadingElement | null>(null);
  const errorRef = useRef<HTMLDivElement | null>(null);
  const runRef = useRef<HTMLButtonElement | null>(null);
  const alternativesResultRef = useRef<HTMLDivElement | null>(null);
  const alternativesErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      epochRef.current += 1;
      operationRef.current?.cancel();
      operationRef.current = null;
      alternativesOperationRef.current?.cancel();
      alternativesOperationRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status === "SUCCESS") resultRef.current?.focus();
    if (status === "ERROR") errorRef.current?.focus();
    if (status === "CANCELLED") runRef.current?.focus();
  }, [status]);

  useEffect(() => {
    if (alternativesStatus === "SUCCESS") alternativesResultRef.current?.focus();
    if (alternativesStatus === "ERROR") alternativesErrorRef.current?.focus();
  }, [alternativesStatus]);

  function run(): void {
    if (operationRef.current !== null) return;

    const epoch = epochRef.current + 1;
    epochRef.current = epoch;
    const operation = requestLocalCFOP(facelets);
    operationRef.current = operation;
    alternativesOperationRef.current?.cancel();
    alternativesOperationRef.current = null;
    setCommitted(null);
    setError(null);
    setAlternatives(null);
    setAlternativesError(null);
    setAlternativesStatus("IDLE");
    setStatus("LOADING");

    void operation.result.then(
      (value) => {
        if (operationRef.current !== operation || epochRef.current !== epoch) return;
        operationRef.current = null;
        setCommitted(value);
        setStatus("SUCCESS");
      },
      (reason: unknown) => {
        if (operationRef.current !== operation || epochRef.current !== epoch) return;
        operationRef.current = null;
        const normalized = normalizeUiCFOPErrorV1(reason);
        if (normalized.code === "REQUEST_CANCELLED") {
          setStatus("CANCELLED");
          return;
        }
        setError(normalized);
        setStatus("ERROR");
      }
    );
  }

  function cancel(): void {
    const operation = operationRef.current;
    if (operation === null) return;
    operationRef.current = null;
    epochRef.current += 1;
    operation.cancel();
    setStatus("CANCELLED");
  }

  function compareAlternatives(): void {
    if (alternativesOperationRef.current !== null) return;
    const operation = requestLocalAlternatives(facelets, 3);
    alternativesOperationRef.current = operation;
    setAlternatives(null);
    setAlternativesError(null);
    setAlternativesStatus("LOADING");

    void operation.result.then(
      (value) => {
        if (alternativesOperationRef.current !== operation) return;
        alternativesOperationRef.current = null;
        setAlternatives(value);
        setAlternativesStatus("SUCCESS");
      },
      (reason: unknown) => {
        if (alternativesOperationRef.current !== operation) return;
        alternativesOperationRef.current = null;
        const normalized = normalizeUiCFOPErrorV1(reason);
        if (normalized.code === "REQUEST_CANCELLED") {
          setAlternativesStatus("CANCELLED");
          return;
        }
        setAlternativesError(normalized);
        setAlternativesStatus("ERROR");
      },
    );
  }

  function cancelAlternatives(): void {
    const operation = alternativesOperationRef.current;
    if (operation === null) return;
    alternativesOperationRef.current = null;
    operation.cancel();
    setAlternativesStatus("CANCELLED");
  }

  const result = committed?.result ?? null;

  return (
    <>
      <section aria-labelledby="cfop-heading" className={styles.section}>
      <p className={styles.sectionLabel}><Text id="ui.separateCfop" /></p>
      <h3 id="cfop-heading"><Text id="ui.humanCfop" /></h3>
      <p className={styles.supportingCopy}><Text id="ui.liveCfopNote" /></p>

      <div aria-atomic="true" aria-live="polite" className="sr-only" role="status">
        {status === "LOADING"
          ? <Text id="ui.cfopWorking" />
          : status === "SUCCESS"
            ? <Text id="ui.cfopReady" />
            : status === "CANCELLED"
              ? <Text id="ui.cfopCanceled" />
              : ""}
      </div>

      <div className={styles.cfopActions}>
        <button
          className={styles.inlineButton}
          disabled={status === "LOADING"}
          onClick={run}
          ref={runRef}
          type="button"
        >
          {status === "SUCCESS" ? <Text id="ui.regenerateCfop" /> : <Text id="ui.generateCfop" />}
        </button>
        {status === "LOADING" ? (
          <button className={styles.inlineButton} onClick={cancel} type="button"><Text id="ui.cancelCfop" /></button>
        ) : null}
      </div>

      {status === "LOADING" ? (
        <div className={styles.infoNote} data-testid="cfop-request-status">
          <strong><Text id="ui.generatingHumanPhases" /></strong>
          <p><Text id="ui.serverStateProcessing" /></p>
        </div>
      ) : null}

      {status === "CANCELLED" ? (
        <div className={styles.infoNote} data-testid="cfop-cancelled-status">
          <strong>CFOP request cancelled</strong>
          <p><Text id="ui.verifiedKeeps" /></p>
        </div>
      ) : null}

      {status === "ERROR" && error !== null ? (
        <div
          className={styles.cfopError}
          data-testid="cfop-error-summary"
          ref={errorRef}
          role="alert"
          tabIndex={-1}
        >
          <p className="mono">{error.code}</p>
          <h4>{error.title}</h4>
          <p>{error.explanation}</p>
          {error.requestId === undefined ? null : (
            <p><Text id="ui.supportId" />{" "}<span className="mono">{error.requestId}</span>
            </p>
          )}
          {error.retryable ? (
            <button className={styles.inlineButton} onClick={run} type="button"><Text id="ui.retryCfop" /></button>
          ) : null}
        </div>
      ) : null}

      {status === "SUCCESS" && result !== null ? (
        <div className={styles.cfopResult} data-testid="cfop-result">
          <h4 ref={resultRef} tabIndex={-1}><Text id="ui.verifiedCfopPhases" /></h4>
          <CFOPResultContent requestId={committed?.requestId} result={result} />
          <LocalSave label="release.localSolution" create={() =>
            newSolutionRecord(facelets, "pll", result.solution.moves, "Human-style CFOP solution", "browser", canonicalCandidate(result))} />
          <SaveProcedureControls
            facelets={facelets}
            moves={result.solution.moves}
            suggestedLabel="Human-style CFOP solution"
          />
          <div className={styles.cfopActions}>
            <button
              className={styles.inlineButton}
              disabled={alternativesStatus === "LOADING"}
              onClick={compareAlternatives}
              type="button"
            >
              {alternativesStatus === "SUCCESS"
                ? <Text id="ui.refreshAlternatives" />
                : <Text id="ui.compareAlternatives" />}
            </button>
            {alternativesStatus === "LOADING" ? (
              <button
                className={styles.inlineButton}
                onClick={cancelAlternatives}
                type="button"
              ><Text id="ui.cancelAlternatives" /></button>
            ) : null}
          </div>
          {alternativesStatus === "LOADING" ? (
            <div className={styles.infoNote} role="status"><Text id="ui.generatingAlternatives" /></div>
          ) : null}
          {alternativesStatus === "CANCELLED" ? (
            <div className={styles.infoNote} role="status"><Text id="ui.cancelledAlternatives" /></div>
          ) : null}
          {alternativesStatus === "ERROR" && alternativesError !== null ? (
            <div
              className={styles.cfopError}
              ref={alternativesErrorRef}
              role="alert"
              tabIndex={-1}
            >
              <h4>{alternativesError.title}</h4>
              <p>{alternativesError.explanation}</p>
              {alternativesError.retryable ? (
                <button
                  className={styles.inlineButton}
                  onClick={compareAlternatives}
                  type="button"
                ><Text id="ui.retryAlternatives" /></button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      </section>
      {alternativesStatus === "SUCCESS" && alternatives !== null ? (
        <div className={styles.comparisonPlacement} ref={alternativesResultRef} tabIndex={-1}>
          <AlternativesComparison facelets={facelets} result={alternatives} />
        </div>
      ) : null}
    </>
  );
}
