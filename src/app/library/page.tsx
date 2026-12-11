import { Text } from "@/components/i18n/Locale";
import type { Metadata } from "next";
import { AlgorithmLibrary } from "@/components/library/AlgorithmLibrary";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Algorithm Library · AES",
  description: "CFOP・Roux・ZZ の手順をブラウザーに保存し、再生と練習に使えます。",
};

export default async function LibraryPage() {
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#library-main"><Text id="ui.skipLibrary" /></a>
    <WorkbenchHeader authUser={authUser} callbackUrl="/library" />
    <main className="app-main" id="library-main" tabIndex={-1}>
      <AlgorithmLibrary />
    </main>
  </>;
}
