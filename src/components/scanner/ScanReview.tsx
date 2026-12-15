"use client";
import { Text } from "@/components/i18n/Locale";

import { useEffect, useRef, useState } from "react";

import { DraftValidationMessage } from "../cube/CubeValidationSummary";
import { CubeNetEditor } from "../cube/CubeNetEditor";
import {
  updateCubeDraftTokenV1,
  validateCubeDraftV1,
  type CubeDraftTokenV1,
  type CubeDraftV1,
} from "../../lib/ui/cubeDraftV1";
import styles from "./scanner.module.css";

type ScanReviewProps = Readonly<{
  initialDraft: CubeDraftV1;
  mismatch: boolean;
  busy: boolean;
  storageError: string | null;
  onUseDraft(draft: CubeDraftV1): void;
  onCancel(): void;
  onRetake(pose: 1 | 2): void;
  onRetakeAll?(): void;
}>;

export function ScanReview({
  initialDraft, mismatch,
  busy,
  storageError,
  onUseDraft,
  onCancel,
  onRetake,
  onRetakeAll,
}: ScanReviewProps) {
  const [draft, setDraft] = useState(initialDraft);
  const [selectedToken, setSelectedToken] = useState<CubeDraftTokenV1>("N");
  const [activeStickerIndex, setActiveStickerIndex] = useState(0);
  const validation = validateCubeDraftV1(draft);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section aria-labelledby="review-heading" className={styles.reviewPanel}>
      <p className={styles.stepLabel}><Text id="ui.scanReview" /></p>
      <h2 id="review-heading" ref={headingRef} tabIndex={-1}><Text id="ui.checkSixFaces" /></h2>
      <p className={styles.reviewIntro}><Text id="ui.scanSuggestion" />{" "}<strong>?</strong>{" "}<Text id="ui.useUnknown" /></p>
      {mismatch && <label className={styles.auto}><input type="checkbox" /><Text id="scan.confirm" /></label>}
      <p><Text id="scan.review" /></p>
      <p><Text id="product.reviewUnknown" /></p>
      <div className={styles.netScrollNote}><Text id="ui.reviewFaceLayout" /></div>
      <CubeNetEditor
        activeStickerIndex={activeStickerIndex}
        canonicalNet
        disabled={busy}
        draft={draft}
        onActivateSticker={setActiveStickerIndex}
        onEditSticker={(index, token) =>
          setDraft((current) => updateCubeDraftTokenV1(current, index, token))
        }
        onSelectToken={setSelectedToken}
        paletteName="scanner-review-palette"
        reviewMode
        selectedToken={selectedToken}
      />
      <div className={styles.reviewSummary} data-state={validation.state}>
        <strong><DraftValidationMessage browser validation={validation} /></strong>
        <span>{validation.unknownCount}{" "}<Text id="ui.unknown" /></span>
      </div>
      {storageError === null ? null : (
        <p className={styles.storageError} role="alert">
          {storageError}
        </p>
      )}
      <p aria-live="polite" className="sr-only" role="status">
        {busy ? <Text id="ui.handoffStarted" /> : ""}
      </p>
      <div className={styles.actions}>
        <button
          className={styles.primaryButton}
          disabled={busy}
          onClick={() => onUseDraft(draft)}
          type="button"
        >
          {busy ? <Text id="common.loading" /> : "Open in Solver"}
        </button>
        {onRetakeAll ? <button type="button" className={styles.secondaryButton} disabled={busy} onClick={onRetakeAll}>Rescan all faces / 全面再撮影</button> : ([1,2] as const).map(pose => <button key={pose} type="button" className={styles.secondaryButton}
          disabled={busy} onClick={() => onRetake(pose)}>Retake pose {pose}</button>)}
        <button
          className={styles.secondaryButton}
          disabled={busy}
          onClick={onCancel}
          type="button"
        ><Text id="ui.cancelScan" /></button>
      </div>
    </section>
  );
}
