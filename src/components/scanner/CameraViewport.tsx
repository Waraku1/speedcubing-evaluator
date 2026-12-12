import { Text, useLocale } from "@/components/i18n/Locale";
import type { RefObject } from "react";

import type { ScanPoseNumberV1 } from "../../lib/detect/scanPoseV1";
import styles from "./scanner.module.css";

type CameraViewportProps = Readonly<{
  canvasRef: RefObject<HTMLCanvasElement | null>;
  videoRef: RefObject<HTMLVideoElement | null>;
  pose: ScanPoseNumberV1;
  active: boolean;
  mirrored: boolean;
  onMirror(value: boolean): void;
}>;

const GUIDES = Object.freeze({
  1: Object.freeze({ top: "White · U", left: "Red · R", right: "Blue · B" }),
  2: Object.freeze({ top: "Yellow · D", left: "Green · F", right: "Orange · L" }),
});

export function CameraViewport({
  canvasRef,
  videoRef,
  pose,
  active,
  mirrored,
  onMirror,
}: CameraViewportProps) {
  const guide = GUIDES[pose];
  const {t} = useLocale();

  return (
    <section aria-labelledby="camera-heading" className={styles.cameraPanel}>
      <div className={styles.cameraHeading}>
        <div>
          <p className={styles.stepLabel}><Text id="ui.pose" />{" "}{pose}{" "}<Text id="ui.ofTwo" /></p>
          <h2 id="camera-heading"><Text id="ui.matchCenters" /></h2>
        </div>
        <span className={styles.localBadge}><Text id="ui.localProcessing" /></span>
      </div>
      <p className={styles.cameraInstruction}><Text id="product.cameraHold" /></p>
      <label className={styles.mirrorToggle}><input type="checkbox" checked={mirrored}
        onChange={event => onMirror(event.target.checked)} /> Mirror view</label>
      <div className={styles.viewport} data-active={active}>
        <video
          aria-hidden="true"
          autoPlay
          className={styles.sourceVideo}
          muted
          playsInline
          ref={videoRef}
        />
        <canvas
          aria-label={t(mirrored ? "product.mirroredPreview" : "product.cameraPreview")}
          data-mirrored={mirrored}
          className={styles.previewCanvas}
          ref={canvasRef}
          role="img"
        />
        <span className={`${styles.guide} ${styles.guideTop}`}>{guide.top}</span>
        <span className={`${styles.guide} ${styles.guideLeft}`}>{mirrored ? guide.right : guide.left}</span>
        <span className={`${styles.guide} ${styles.guideRight}`}>{mirrored ? guide.left : guide.right}</span>
      </div>
    </section>
  );
}
