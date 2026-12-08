import type { Metadata } from "next";
import { AlgorithmLibrary } from "@/components/library/AlgorithmLibrary";
import { WorkbenchHeader } from "@/components/workbench/WorkbenchHeader";
import { getAuthUserV1 } from "@/lib/auth/getAuthUserV1";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Algorithm Library · AES",
  description: "Organize and practice your saved CFOP algorithms.",
};

export default async function LibraryPage() {
  const authUser = await getAuthUserV1();
  return <>
    <a className="skip-link" href="#library-main">Skip to algorithm library</a>
    <WorkbenchHeader authUser={authUser} callbackUrl="/library" />
    <main className="app-main" id="library-main" tabIndex={-1}>
      <AlgorithmLibrary />
    </main>
  </>;
}
