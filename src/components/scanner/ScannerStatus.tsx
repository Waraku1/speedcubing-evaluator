import { Text } from "@/components/i18n/Locale";
import type { ScanDiagnostics } from "@/lib/detect/scannerRuntimeV1";
import type { ScannerStateV1 } from "./ScannerController";
import styles from "./scanner.module.css";

type ScannerStatusProps = Readonly<{
  state: ScannerStateV1;
  message: string;
  automatic: boolean;
  acceptedSamples: number;
  requiredSamples: number;
  diagnostics?: ScanDiagnostics;
}>;

export function ScannerStatus({
  state,
  message,
  acceptedSamples,
  automatic, requiredSamples,
  diagnostics,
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
      {scanning && automatic ? (
        <p aria-live="off" className={styles.sampleProgress}><Text id="ui.stableSamples" />{" "}{acceptedSamples}{" "}<Text id="ui.of" />{" "}{requiredSamples}
        </p>
      ) : null}
      {diagnostics && <details>
        <summary>Camera diagnostics</summary>
        <p><Text id="product.diagnosticsLocal" /></p>
        <dl>{(["missing","confidence","geometry","centerMismatch","colorUncertain","latency"] as const).map(key =>
          <div key={key}><dt><Text id={`product.scan.${key}`} /></dt><dd data-scan-diagnostic={key}>{diagnostics[key]}{key === "latency" ? " ms" : ""}</dd></div>
        )}</dl>
      </details>}
    </div>
  );
}
