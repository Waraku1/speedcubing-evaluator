import { Text, useLocale } from "@/components/i18n/Locale";
import { forwardRef } from "react";

import {
  CUBE_DRAFT_FACES_V1,
  type LocalCubeValidationV1,
} from "../../lib/ui/cubeDraftV1";
import styles from "./cube.module.css";

type CubeValidationSummaryProps = Readonly<{
  validation: LocalCubeValidationV1;
  onFocusProblem(): void;
}>;

export const CubeValidationSummary = forwardRef<
  HTMLDivElement,
  CubeValidationSummaryProps
>(function CubeValidationSummary({ validation, onFocusProblem }, ref) {
  const { t } = useLocale();
  return (
    <div
      className={styles.validationSummary}
      data-state={validation.state}
      ref={ref}
      tabIndex={-1}
    >
      <div className={styles.validationHeadingRow}>
        <div>
          <p className={styles.validationLabel}><Text id="ui.draftStatus" /></p>
          <p className={styles.validationState}><Text id={`validation.${validation.state}`} /></p>
        </div>
        <span className={styles.unknownBadge}>
          {validation.unknownCount}{" "}<Text id="ui.unknown" /></span>
      </div>
      <p className={styles.validationMessage}><DraftValidationMessage validation={validation} /></p>
      <ul className={styles.countList} aria-label={t("validation.counts")}>
        {CUBE_DRAFT_FACES_V1.map((face) => (
          <li key={face}>
            <span>{face}</span>
            <strong>{validation.counts[face]}/9</strong>
          </li>
        ))}
      </ul>
      {validation.firstProblemIndex !== null ? (
        <button
          className={styles.problemButton}
          onClick={onFocusProblem}
          type="button"
        ><Text id="ui.nextSticker" /></button>
      ) : null}
      <p className={styles.serverNote}><Text id="ui.serverCheck" /></p>
    </div>
  );
});

export function DraftValidationMessage({ validation, browser = false }: { validation: LocalCubeValidationV1; browser?: boolean }) {
  if (validation.state === "EMPTY") return <Text id="validation.emptyMessage" />;
  if (validation.state === "INCOMPLETE") return <Text id="validation.missing" values={{ n: validation.unknownCount }} />;
  if (validation.state === "READY") return <Text id={browser ? "product.browserDraftReady" : "validation.ready"} />;
  return <Text id="validation.invalid" />;
}
