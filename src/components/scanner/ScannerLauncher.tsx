import { Text } from "@/components/i18n/Locale";
import styles from "./scanner.module.css";

type ScannerLauncherProps = Readonly<{
  disabled: boolean;
  onStart(): void;
}>;

export function ScannerLauncher({ disabled, onStart }: ScannerLauncherProps) {
  return (
    <section aria-labelledby="scanner-start-heading" className={styles.launcher}>
      <p className={styles.stepLabel}><Text id="ui.optionalAcquisition" /></p>
      <h2 id="scanner-start-heading"><Text id="ui.deviceCamera" /></h2>
      <p><Text id="ui.cameraPrivacy" /></p>
      <button
        className={styles.primaryButton}
        disabled={disabled}
        onClick={onStart}
        type="button"
      ><Text id="ui.startCamera" /></button>
    </section>
  );
}
