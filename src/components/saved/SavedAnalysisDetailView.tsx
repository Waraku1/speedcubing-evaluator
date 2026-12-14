"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  parseSavedAnalysisDetailResponseV1,
  savedAnalysisJsonV1,
  SavedAnalysisClientErrorV1,
  type SavedAnalysisDetailClientV1,
} from "../../lib/ui/savedAnalysisClientV1";
import { LocalSave } from "@/components/library/LocalSave";
import { newAnalysisRecord } from "@/lib/local-library/records";
import { evaluationDocument } from "@/lib/ui/evaluateCube";
import { EvaluationResultPanel } from "../results/EvaluationResultPanel";
import styles from "./saved.module.css";

export function SavedAnalysisDetailView({ id }: Readonly<{ id: string }>) {
  const { t: localize } = useLocale();
  const [detail, setDetail] = useState<SavedAnalysisDetailClientV1 | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [traceExpanded, setTraceExpanded] = useState(false);
  const [tracePage, setTracePage] = useState(0);
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const resultRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/saved-analyses/${encodeURIComponent(id)}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const parsed = parseSavedAnalysisDetailResponseV1(
          await savedAnalysisJsonV1(response),
          response.ok
        );
        setDetail(parsed);
        window.setTimeout(() => resultRef.current?.focus(), 0);
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(
          reason instanceof SavedAnalysisClientErrorV1
            ? reason.message
            : "Saved-analysis storage could not be reached."
        );
      }
    })();
    return () => controller.abort();
  }, [id]);

  if (error !== null) {
    return (
      <div className={styles.errorMessage} role="alert">
        <h2><Text id="ui.analysisUnavailable" /></h2>
        <p>{error}</p>
        <Link href="/saved"><Text id="ui.backAnalyses" /></Link>
      </div>
    );
  }
  if (detail === null) return <p aria-live="polite"><Text id="ui.loadingSnapshot" /></p>;

  return (
    <div className={styles.detailLayout}>
      <nav aria-label={localize("ui.savedAnalysisNav")}>
        <Link href="/saved"><Text id="ui.allSavedAnalyses" /></Link>
      </nav>
      <div className={styles.snapshotIdentity}>
        <p className={styles.eyebrow}><Text id="ui.savedSnapshot" /></p>
        <h2>{detail.savedAnalysis.label ?? <Text id="ui.untitledAnalysis" />}</h2>
        <p><Text id="ui.stored" />{" "}{new Date(detail.savedAnalysis.createdAt).toLocaleString()}<Text id="ui.snapshotNotice" /></p>
      </div>
      <LocalSave key={detail.savedAnalysis.id} label="local.localCopy" create={() =>
        newAnalysisRecord(detail.savedAnalysis.cubeState.facelets, evaluationDocument(detail.analysis), detail.savedAnalysis.label ?? "DomainDemandV1", "account-copy", detail.cfop)} />
      <EvaluationResultPanel
        facelets={detail.savedAnalysis.cubeState.facelets}
        onSelectTraceRecord={setSelectedRecordId}
        onTraceExpandedChange={setTraceExpanded}
        onTracePageChange={setTracePage}
        ref={resultRef}
        result={detail.analysis}
        selectedTraceRecordId={selectedRecordId}
        snapshot={{
          id: detail.savedAnalysis.id,
          createdAt: detail.savedAnalysis.createdAt,
          ...(detail.cfop === undefined ? {} : { cfop: detail.cfop }),
        }}
        traceExpanded={traceExpanded}
        tracePage={tracePage}
      />
    </div>
  );
}
