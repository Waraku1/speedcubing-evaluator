import { Text } from "@/components/i18n/Locale";
import Link from "next/link";
import { ResearchPage } from "../../components/research/ResearchPage";
import styles from "../../components/research/research.module.css";
import { INSTRUCTIONAL_SOURCES } from "../../lib/experimental-execution/v2/evidence";
import { WRIST_EVIDENCE } from "../../lib/experimental-execution/v2_1/evidence";
import { benchmarkLinks } from "../../lib/research/evidence-links";

export const dynamic = "force-dynamic";

export const metadata = { title: "研究概要 | AES", description: "AES の段階別探索、数学的検証、実験的な手順比較の仕組み。" };

const instructional = [
  ["CubeVoyage · 基本の持ち方と回し方", INSTRUCTIONAL_SOURCES["CV-BASIC"].url],
  ["CubeVoyage · 高度な指使い", INSTRUCTIONAL_SOURCES["CV-ADVANCED"].url],
  ["J Perm · Finger Tricks", INSTRUCTIONAL_SOURCES["JPERM-FINGERTRICKS"].url],
  ["Ruwix · Finger Tricks", WRIST_EVIDENCE.ruwixRight.url],
  ["Speedsolving Wiki · Finger tricks", WRIST_EVIDENCE.wikiWrist.url],
] as const;

export default function Research() {
  return <ResearchPage path="/research">
    <section className={styles.hero} aria-labelledby="research-title">
      <div>
        <h1 id="research-title"><Text id="ui.researchTitle" /></h1>
        <p><Text id="ui.researchIntro" /></p>
        <div className={styles.actions}>
          <Link href="/demo" className={styles.primaryAction}><Text id="ui.startDemo" /></Link>
          <Link href="/research/benchmarks" className={styles.secondaryAction}><Text id="ui.seeBenchmarks" /></Link>
        </div>
      </div>
      <ol className={styles.heroPanel} aria-label="Solver の処理">
        <li><strong><Text id="ui.researchStep1" /></strong><span><Text id="ui.researchStep1Note" /></span></li>
        <li><strong><Text id="ui.researchStep2" /></strong><span><Text id="ui.researchStep2Note" /></span></li>
        <li><strong><Text id="ui.researchStep3" /></strong><span><Text id="ui.researchStep3Note" /></span></li>
      </ol>
    </section>

    <section className={styles.section} aria-labelledby="claims">
      <h2 id="claims"><Text id="ui.researchOutcomes" /></h2>
      <div className={`${styles.columns} ${styles.three}`}>
        <article className={styles.card}>
          <h3><Text id="ui.mathProperties" /></h3>
          <p><Text id="ui.mathPropertiesNote" /></p>
        </article>
        <article className={styles.card}>
          <h3><Text id="ui.canonicalDemand" /></h3>
          <p><Text id="ui.canonicalDemandNote" /></p>
        </article>
        <article className={styles.card}>
          <h3><Text id="ui.experimentalObservations" /></h3>
          <p><Text id="ui.experimentalObservationsNote" /></p>
        </article>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="search">
      <h2 id="search"><Text id="ui.searchVerification" /></h2>
      <div className={styles.columns}>
        <article className={styles.card}>
          <h3><Text id="ui.ida" /></h3>
          <p><Text id="ui.idaNote" /></p>
          <p><Text id="ui.idaScope" /></p>
        </article>
        <article className={styles.card}>
          <h3><Text id="ui.stageGoals" /></h3>
          <p><Text id="ui.stageGoalsNote" /></p>
          <p><Text id="ui.researchCoordinates" /></p>
        </article>
        <article className={styles.card}>
          <h3><Text id="ui.independentReplay" /></h3>
          <p><Text id="ui.independentReplayNote" /></p>
        </article>
        <article className={styles.card}>
          <h3><Text id="ui.pareto" /></h3>
          <p><Text id="ui.paretoNote" /></p>
        </article>
      </div>
      <p className={styles.note}><a href={benchmarkLinks.solver}><Text id="ui.solverDetails" /></a></p>
    </section>

    <section className={styles.section} aria-labelledby="execution">
      <h2 id="execution"><Text id="ui.notationToExecution" /></h2>
      <p><Text id="ui.sameMovePrefix" />{" "}<code>R</code>{" "}<Text id="ui.sameMoveExplanation" /></p>
      <div className={`${styles.columns} ${styles.three}`}>
        <article className={styles.card}>
          <h3><Text id="ui.techniques" /></h3>
          <p><Text id="ui.techniquesNote" /></p>
        </article>
        <article className={styles.card}>
          <h3><Text id="ui.gripCompatibility" /></h3>
          <p><Text id="ui.gripCompatibilityNote" /></p>
        </article>
        <article className={styles.card}>
          <h3><Text id="ui.techniquePaths" /></h3>
          <p><Text id="ui.techniquePathsNote" /></p>
        </article>
      </div>
    </section>

    <section className={styles.section} aria-labelledby="sources">
      <h2 id="sources"><Text id="ui.instructionalSources" /></h2>
      <p><Text id="ui.instructionalExample" /></p>
      <ul className={styles.sourceList}>
        {instructional.map(([label, url]) => <li key={url}><a href={url}>{label}</a></li>)}
      </ul>
      <p className={styles.note}><Text id="ui.instructionalLimits" /><br /><a href={benchmarkLinks.execution}><Text id="ui.executionSpec" /></a></p>
    </section>
  </ResearchPage>;
}
