import { Text } from "@/components/i18n/Locale";
import type { Metadata } from "next";
import Link from "next/link";
import { validScannerReturnId } from "@/lib/ui/scannerReturn";
import { scannerAvailable, scannerModelBundled } from "@/lib/release/scannerAsset";

import { ScannerController } from "../../components/scanner/ScannerController";
import { WorkbenchHeader } from "../../components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "../../lib/auth/getAuthUserV1";
import styles from "../../components/scanner/scanner.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Scanner · AES",
  description: "AES Scanner",
};

export default async function DetectPage({searchParams}: {searchParams:Promise<{scan?:string}>}) {
  const scan = (await searchParams).scan;
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#scanner-main"><Text id="ui.skipScanner" /></a>
    <WorkbenchHeader authUser={authUser} callbackUrl="/detect" />
    <main className="app-main" id="scanner-main" tabIndex={-1}>
      <header className={styles.pageIntro}>
        <h1>Scanner</h1>
        <p><Text id={scannerModelBundled ? "ui.scanIntro" : scannerAvailable ? "release.scannerLocalModel" : "release.scannerUnavailable"} /></p>
      </header>
      <section className={styles.launcher}>
        <h2>Guided Scanner / ガイド付き認識</h2>
        <p>Six-face camera color sampling. No model file required. / モデル不要の6面カメラ色認識。</p>
        <Link className={styles.primaryButton} href={validScannerReturnId(scan) ? "/detect/guided?scan="+scan : "/detect/guided"}>Open guided Scanner / ガイド付きScannerを開く</Link>
      </section>
      {scannerAvailable ? <ScannerController returnId={validScannerReturnId(scan) ? scan : undefined} /> : <Link href="/"><Text id="ui.manualEntryLink" /></Link>}
    </main>
  </>;
}
