import { Text } from "@/components/i18n/Locale";
import { forwardRef } from "react";

import type { UiEvaluateResultV1 } from "../../lib/ui/evaluateUiTypesV1";
import type { CFOPResultV1 } from "../../types/cfop-v1";

import { DemandResults } from "./DemandResults";
import {
  HumanStyleSolutionPanel,
  SavedHumanStyleSolutionPanel,
} from "./HumanStyleSolutionPanel";
import { TraceExplorer } from "./TraceExplorer";
import { UnavailableStagesPanel } from "./UnavailableStagesPanel";
import { VerifiedSolutionPanel } from "./VerifiedSolutionPanel";
import styles from "./results.module.css";

type EvaluationResultPanelProps = Readonly<{
  facelets: string;
  result: UiEvaluateResultV1;
  traceExpanded: boolean;
  tracePage: number;
  selectedTraceRecordId: string | null;
  onTraceExpandedChange(expanded: boolean): void;
  onTracePageChange(page: number): void;
  onSelectTraceRecord(recordId: string | null): void;
  snapshot?: Readonly<{
    id: string;
    createdAt: string;
    cfop?: CFOPResultV1;
  }>;
}>;

export const EvaluationResultPanel = forwardRef<
  HTMLHeadingElement,
  EvaluationResultPanelProps
>(function EvaluationResultPanel(
  {
    result,
    facelets,
    traceExpanded,
    tracePage,
    selectedTraceRecordId,
    onTraceExpandedChange,
    onTracePageChange,
    onSelectTraceRecord,
    snapshot,
  },
  ref
) {
  return (
    <section
      aria-labelledby="result-heading"
      className={styles.resultPanel}
      data-testid="result-shell"
    >
      <p className={styles.eyebrow}>
        {snapshot === undefined ? <Text id="ui.liveEvaluation" /> : <Text id="ui.savedSnapshot" />}
      </p>
      <h2 id="result-heading" ref={ref} tabIndex={-1}>
        {snapshot === undefined ? <Text id="ui.evaluationResult" /> : <Text id="ui.analysisSnapshot" />}
      </h2>
      <p className={styles.resultIntro}>
        {snapshot === undefined
          ? <Text id="ui.evaluationProvenance" />
          : <Text id="ui.snapshotNoRerun" />}
      </p>
      <dl className={styles.requestMetadata}>
        <div>
          <dt>{snapshot === undefined ? <Text id="ui.requestId" /> : <Text id="ui.savedRecordId" />}</dt>
          <dd className="mono">{snapshot?.id ?? result.requestId}</dd>
        </div>
        <div>
          <dt>{snapshot === undefined ? <Text id="ui.build" /> : <Text id="ui.savedAt" />}</dt>
          <dd className={snapshot === undefined ? "mono" : undefined}>
            {snapshot === undefined
              ? result.build.commit
              : new Date(snapshot.createdAt).toLocaleString()}
          </dd>
        </div>
      </dl>

      <div className={styles.solutionGrid}>
        <VerifiedSolutionPanel
          facelets={facelets}
          showSaveProcedure={snapshot === undefined}
          solution={result.solution}
          solverDurationMs={result.timings.solverDurationMs}
        />
        {snapshot === undefined ? (
          <HumanStyleSolutionPanel facelets={facelets} />
        ) : (
          <SavedHumanStyleSolutionPanel result={snapshot.cfop} />
        )}
      </div>
      <section aria-labelledby="analysis-heading" className={styles.analysisRegion}>
        <p className={styles.eyebrow}><Text id="ui.analysis" /></p>
        <h3 id="analysis-heading"><Text id="ui.evalAnalysis" /></h3>
        <p className={styles.supportingCopy}><Text id="ui.evaluationArtifact" /></p>
        <DemandResults demand={result.demand} warnings={result.warnings} />
        <UnavailableStagesPanel availability={result.availability} />
        <TraceExplorer
          expanded={traceExpanded}
          onExpandedChange={onTraceExpandedChange}
          onPageChange={onTracePageChange}
          onSelectRecord={onSelectTraceRecord}
          page={tracePage}
          result={result}
          selectedRecordId={selectedTraceRecordId}
        />
      </section>
    </section>
  );
});
