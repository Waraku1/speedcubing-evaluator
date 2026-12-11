import { Text } from "@/components/i18n/Locale";
import Link from "next/link";
import { EvaluatorWorkbench } from "../components/workbench/EvaluatorWorkbench";
import { WorkbenchHeader } from "../components/workbench/WorkbenchHeader";
import { SavedAnalysisAuthProvider } from "../components/saved/SavedAnalysisAuthContext";
import { getAuthUserV1 } from "../lib/auth/getAuthUserV1";
import { SOLVER_EXAMPLES, exampleId } from "../lib/ui/solverExamples";

export const dynamic = "force-dynamic";

export default async function Home() {
  const authUser = await getAuthUserV1();

  return <>
    <a className="skip-link" href="#workbench-main"><Text id="ui.skipEvaluate" /></a>
    <WorkbenchHeader authUser={authUser} />
    <main className="app-main" id="workbench-main" tabIndex={-1}>
      <section className="product-intro" aria-labelledby="product-title">
        <div className="product-lead">
          <p className="product-name" lang="en">Algorithm Evaluator for Speedcubing</p>
          <h1 id="product-title"><Text id="ui.productTitle" /></h1>
          <p><Text id="ui.productIntro" /></p>
          <div className="product-actions">
            <Link className="product-primary" href={`/solver?example=${exampleId(SOLVER_EXAMPLES[0])}`}><Text id="ui.tryExamples" /></Link>
            <Link className="product-secondary" href="/solver"><Text id="ui.openSolver" /></Link>
          </div>
          <div className="product-workflows" aria-label="ワークフロー">
            <a href="#evaluate"><Text id="ui.evaluateLink" /></a>
            <Link href="/detect" prefetch={false}><Text id="ui.scannerLink" /></Link>
            <Link href="/library">Library →</Link>
            <Link href="/research"><Text id="ui.researchLink" /></Link>
            <Link href="/demo"><Text id="ui.demoLink" /></Link>
          </div>
        </div>
        <dl className="product-evidence">
          <div><dt className="verified-text"><Text id="ui.mathematicalVerification" /></dt><dd><Text id="ui.homeReplay" /></dd></div>
          <div><dt>DomainDemandV1</dt><dd><Text id="ui.homeCanonical" /></dd></div>
          <div><dt><Text id="ui.experimentalModels" /></dt><dd><Text id="ui.homeModel" /></dd></div>
        </dl>
      </section>
      <section id="evaluate" aria-labelledby="evaluate-title" className="evaluate-section">
        <div className="evaluate-heading"><h2 id="evaluate-title"><Text id="ui.evaluate" /></h2><p><Text id="ui.homeEvaluate" /></p></div>
        <SavedAnalysisAuthProvider authenticated={authUser !== null}>
          <EvaluatorWorkbench />
        </SavedAnalysisAuthProvider>
      </section>
    </main>
  </>;
}
