import { Text } from "@/components/i18n/Locale";
import type { ScannerStateV1 } from "./ScannerController";
import styles from "./scanner.module.css";

type ScannerStatusProps = Readonly<{
  state: ScannerStateV1;
  message: string;
  acceptedSamples: number;
  requiredSamples: number;
}>;

export function ScannerStatus({
  state,
  message,
  acceptedSamples,
  requiredSamples,
}: ScannerStatusProps) {
  const scanning =
    state === "SCANNING_POSE_1" || state === "SCANNING_POSE_2";

  return (
    <div
      className={styles.status}
      data-state={state}
    >
      <div
        aria-atomic="true"
        aria-live={state === "ERROR" ? "assertive" : "polite"}
        role={state === "ERROR" ? "alert" : "status"}
      >
        <strong><Text id={`scanner.state.${state}`} /></strong>
        <p>{message}</p>
      </div>
      {scanning ? (
        <p aria-live="off" className={styles.sampleProgress}><Text id="ui.stableSamples" />{" "}{acceptedSamples}{" "}<Text id="ui.of" />{" "}{requiredSamples}
        </p>
      ) : null}
    </div>
  );
}
