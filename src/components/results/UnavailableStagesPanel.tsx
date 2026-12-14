import { Text } from "@/components/i18n/Locale";
import type { UiDownstreamAvailabilityV1 } from "../../lib/ui/evaluateUiTypesV1";

import styles from "./results.module.css";

type UnavailableStagesPanelProps = Readonly<{
  availability: UiDownstreamAvailabilityV1;
}>;

export function UnavailableStagesPanel({
  availability,
}: UnavailableStagesPanelProps) {
  return (
    <section aria-labelledby="availability-heading" className={styles.section}>
      <p className={styles.sectionLabel}><Text id="ui.semanticBoundary" /></p>
      <h3 id="availability-heading"><Text id="ui.downstream" /></h3>
      <dl className={styles.availabilityList}>
        <div>
          <dt><Text id="ui.demandAnalysis" /></dt>
          <dd><span aria-hidden="true">✓</span>{" "}<Text id="ui.available" /></dd>
        </div>
        <div>
          <dt>Entropy</dt>
          <dd><span aria-hidden="true">—</span>{" "}<Text id="ui.notSemantic" /></dd>
        </div>
        <div>
          <dt>Interpretation</dt>
          <dd><span aria-hidden="true">—</span>{" "}<Text id="ui.notSemantic" /></dd>
        </div>
        <div>
          <dt>Evaluation</dt>
          <dd><span aria-hidden="true">—</span>{" "}<Text id="ui.notSemantic" /></dd>
        </div>
      </dl>
      <p className={styles.reasonLine}><Text id="ui.reason" />{" "}<span className="mono">{availability.entropy.reason}</span>
      </p>
      <p className={styles.supportingCopy}><Text id="ui.demandLimit" /></p>
    </section>
  );
}
