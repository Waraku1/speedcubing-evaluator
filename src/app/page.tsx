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
    <a className="skip-link" href="#workbench-main">評価ワークベンチへ移動</a>
    <WorkbenchHeader authUser={authUser} />
    <main className="app-main" id="workbench-main" tabIndex={-1}>
      <section className="product-intro" aria-labelledby="product-title">
        <div className="product-lead">
          <p className="product-name" lang="en">Algorithm Evaluator for Speedcubing</p>
          <h1 id="product-title" lang="en">Beyond the shortest solution.</h1>
          <p>ルービックキューブの手順を見つけ、比べ、分析し、保存して練習するためのワークベンチです。CFOP・Roux・ZZ の段階別に候補を探せます。</p>
          <div className="product-actions">
            <Link className="product-primary" href={`/solver?example=${exampleId(SOLVER_EXAMPLES[0])}`}>検証済みの例を試す</Link>
            <Link className="product-secondary" href="/solver">Solver を開く</Link>
          </div>
          <div className="product-workflows" aria-label="ワークフロー">
            <a href="#evaluate">Evaluate ↓</a>
            <Link href="/detect" prefetch={false}>Scanner →</Link>
            <Link href="/library">Library →</Link>
            <Link href="/research">研究と検証結果 →</Link>
            <Link href="/demo">ガイド付きデモ →</Link>
          </div>
        </div>
        <dl className="product-evidence">
          <div><dt className="verified-text">数学的な検証</dt><dd>各手順を実際に再生し、指定したゴールへの到達を確認します。</dd></div>
          <div><dt>DomainDemandV1</dt><dd>Evaluate が生成する、出典と観測状態を備えた正規の分析結果です。</dd></div>
          <div><dt>実験的な実行モデル</dt><dd>駆動や持ち替えを仮定して比較します。疲労や速さの実測値は扱いません。</dd></div>
        </dl>
      </section>
      <section id="evaluate" aria-labelledby="evaluate-title" className="evaluate-section">
        <div className="evaluate-heading"><h2 id="evaluate-title" lang="en">Evaluate</h2><p>キューブを入力し、検証済みの解法と DomainDemandV1 を確認します。</p></div>
        <SavedAnalysisAuthProvider authenticated={authUser !== null}>
          <div lang="en"><EvaluatorWorkbench /></div>
        </SavedAnalysisAuthProvider>
      </section>
    </main>
  </>;
}
