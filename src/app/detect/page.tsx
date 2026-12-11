import { Text } from "@/components/i18n/Locale";
import type { Metadata } from "next";

import { ScannerController } from "../../components/scanner/ScannerController";
import { WorkbenchHeader } from "../../components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "../../lib/auth/getAuthUserV1";
import styles from "../../components/scanner/scanner.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Scanner · AES",
  description: "カメラで 2 つの持ち方を撮影し、すべてのステッカーを確認してから下書きを使用します。",
};

export default async function DetectPage() {
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#scanner-main"><Text id="ui.skipScanner" /></a>
    <WorkbenchHeader authUser={authUser} callbackUrl="/detect" />
    <main className="app-main" id="scanner-main" tabIndex={-1}>
      <header className={styles.pageIntro}>
        <h1><Text id="ui.scanner" /></h1>
        <p><Text id="ui.scanIntro" /></p>
      </header>
      <div><ScannerController /></div>
    </main>
  </>;
}
