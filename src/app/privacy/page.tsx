import { Text } from "@/components/i18n/Locale";
import { NoticePage } from "@/components/notices/NoticePage";
import { scannerAvailable, scannerModelBundled } from "@/lib/release/scannerAsset";
import { serverComputationEnabled } from "@/lib/release/serverComputation";

export const metadata = { title: "プライバシー | AES" };

export default function PrivacyPage() {
  return <NoticePage path="/privacy">
    <h2><Text id="privacy.browserTitle" /></h2>
    <p><Text id="privacy.browser" /></p>
    <p><Text id={serverComputationEnabled() ? "privacy.serverEnabled" : "release.computeDisabled"} /></p>
    <p><Text id="privacy.storage" /></p>
    <p><Text id="privacy.history" /></p>

    <h2><Text id="privacy.accountTitle" /></h2>
    <p><Text id="privacy.account" /></p>
    <p><Text id="privacy.deletion" /></p>

    <h2><Text id="nav.scanner" /></h2>
    <p><Text id={scannerAvailable ? "privacy.scannerEnabled" : "release.scannerUnavailable"} /></p>
    {scannerAvailable && !scannerModelBundled && <p><Text id="release.scannerLocalModel" /></p>}
  </NoticePage>;
}
