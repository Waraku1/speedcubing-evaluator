import { Text } from "@/components/i18n/Locale";
import Link from "next/link";
import { ResearchPage } from "../../components/research/ResearchPage";
import styles from "../../components/research/research.module.css";
import { exampleId, SOLVER_EXAMPLES } from "../../lib/ui/solverExamples";

export const dynamic = "force-dynamic";

export const metadata = { title: "ガイド付きデモ | AES", description: "AES Solver の四つの検証済み設定で、ライブ探索から再生と保存まで体験。" };

export default function Demo() {
  return <ResearchPage path="/demo">
    <section className={styles.hero} aria-labelledby="demo-title">
      <div>
        <h1 id="demo-title"><span className={styles.phrase}><Text id="ui.demoTitleFirst" /></span><wbr /><span className={styles.phrase}><Text id="ui.demoTitleSecond" /></span></h1>
        <p><Text id="ui.demoIntro" /></p>
        <div className={styles.actions}><a className={styles.primaryAction} href="#examples"><Text id="ui.chooseExample" /></a></div>
      </div>
      <ol className={styles.heroPanel} aria-label="デモの流れ">
        <li><strong><Text id="ui.search" /></strong><span><Text id="ui.readProof" /></span></li>
        <li><strong><Text id="ui.compare" /></strong><span><Text id="ui.demoCompare" /></span></li>
        <li><strong><Text id="ui.replaySave" /></strong><span><Text id="ui.demoSave" /></span></li>
      </ol>
    </section>

    <section id="examples" className={styles.section} aria-labelledby="example-title">
      <h2 id="example-title"><Text id="ui.chooseExample" /></h2>
      <div className={styles.columns}>
        {SOLVER_EXAMPLES.map(example => {
          const label = example.label.slice(example.label.indexOf("·") + 2);
          const id = exampleId(example);
          return <article key={id} className={styles.card}>
            <p className={styles.tag}>{example.method.toUpperCase()}</p>
            <h3 lang="en">{label}</h3>
            <p><Text id={`copy.example.${example.id}`} /></p>
            <p><Text id={`copy.demo.${example.id}`} /></p>
            <Link className={styles.primaryAction} href={`/solver?example=${id}`} aria-label={`${label} を Solver で開く`}><Text id="ui.demoOpen" /></Link>
          </article>;
        })}
      </div>
    </section>

    <section className={styles.section} aria-labelledby="guide-title">
      <h2 id="guide-title"><Text id="ui.demoControls" /></h2>
      <ol className={styles.guide}>
        <li><Text id="ui.demoStartPhrase" />{" "}<b><Text id="ui.searchLabel" /></b>{" "}<Text id="ui.demoStartEnd" /></li>
        <li><Text id="ui.demoProofPhrase" />{" "}<b><Text id="ui.provenShortest" /></b>{" "}<Text id="ui.demoProofEnd" /></li>
        <li><Text id="ui.demoAlternative" /></li>
        <li><b><Text id="ui.nextMove" /></b>{" "}<Text id="ui.demoStep" /><b><Text id="ui.saveAlgorithmAria" /></b>{" "}<Text id="ui.demoPress" /><b><Text id="ui.openLibrary" /></b>{" "}<Text id="ui.demoLibraryEnd" /></li>
        <li><Text id="ui.demoReturn" />{" "}<b lang="en">Demo</b>{" "}<Text id="ui.demoReturnEnd" /></li>
      </ol>
      <aside className={styles.note} aria-label="ライブ探索と計測記録">
        <p><Text id="ui.demoBounds" /></p>
        <p><Text id="ui.demoPast" />{" "}<Link href="/research/benchmarks#browser"><Text id="ui.demoBrowser" /></Link></p>
      </aside>
    </section>
  </ResearchPage>;
}
