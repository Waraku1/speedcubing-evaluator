import { Text } from "@/components/i18n/Locale";
import Link from "next/link";
import { EvaluatorWorkbench } from "../../components/workbench/EvaluatorWorkbench";
import { WorkbenchHeader } from "../../components/workbench/WorkbenchHeader";
import { SavedAnalysisAuthProvider } from "../../components/saved/SavedAnalysisAuthContext";
import { getAuthUserV1 } from "../../lib/auth/getAuthUserV1";
import { serverComputationEnabled } from "@/lib/release/serverComputation";

export const dynamic = "force-dynamic";

export default async function Home() {
  const authUser = await getAuthUserV1();

  return <>
    <a className="skip-link" href="#workbench-main"><Text id="ui.skipEvaluate" /></a>
    <WorkbenchHeader authUser={authUser} callbackUrl="/evaluate" />
    <main className="app-main" id="workbench-main" tabIndex={-1}>
      <header className="evaluate-heading">
        <div>
          <h1><Text id="ui.evaluate" /></h1>
          <p><Text id="release.evaluateIntro" /></p>
        </div>
        <Link href="/demo"><Text id="release.guidedDemo" /></Link>
      </header>
      <div id="evaluate">
        <SavedAnalysisAuthProvider authenticated={authUser !== null}>
          <EvaluatorWorkbench allowServerComputation={serverComputationEnabled()} />
        </SavedAnalysisAuthProvider>
      </div>
    </main>
  </>;
}
