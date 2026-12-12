import { Text } from "@/components/i18n/Locale";
import type { UiSolutionV1 } from "../../lib/ui/evaluateUiTypesV1";

import { LocalSave } from "@/components/library/LocalSave";
import { newSolutionRecord } from "@/lib/local-library/records";
import { SaveProcedureControls } from "../procedures/SaveProcedureControls";
import { ResultDisclosure } from "./ResultDisclosure";
import styles from "./results.module.css";

type VerifiedSolutionPanelProps = Readonly<{
  facelets: string;
  liveSource?: "browser" | "server-compatibility";
  solution: UiSolutionV1;
  solverDurationMs: number;
}>;

export function VerifiedSolutionPanel({
  facelets,
  liveSource,
  solution,
  solverDurationMs,
}: VerifiedSolutionPanelProps) {
  return (
    <section aria-labelledby="verified-solution-heading" className={styles.section}>
      <div className={styles.headingRow}>
        <div>
          <p className={styles.sectionLabel}><Text id="ui.solutionProvenance" /></p>
          <h3 id="verified-solution-heading"><Text id="ui.verifiedSolution" /></h3>
        </div>
        <span aria-label="Solution verification: Verified" className={styles.verifiedBadge}>
          <span aria-hidden="true">✓</span>{" "}<Text id="ui.verified" /></span>
      </div>

      {solution.moves.length === 0 ? (
        <p className={styles.emptySequence}><Text id="ui.noMovesRequired" /></p>
      ) : (
        <ol aria-label="Ordered verified solution moves" className={styles.moveList}>
          {solution.moves.map((move, index) => (
            <li
              className={styles.moveToken}
              data-move-index={index}
              data-move-token={move}
              key={`${index}:${move}`}
            >
              <span className="sr-only"><Text id="ui.move" />{" "}{index + 1}: </span>
              {move}
            </li>
          ))}
        </ol>
      )}

      <dl className={styles.compactMetrics}>
        <div>
          <dt>HTM</dt>
          <dd>{solution.htm}</dd>
        </div>
        <div>
          <dt>QTM</dt>
          <dd>{solution.qtm}</dd>
        </div>
      </dl>

      {liveSource && <>
        <LocalSave label="release.localSolution" create={() =>
          newSolutionRecord(facelets, "pll", solution.moves, "Verified solution", liveSource)} />
        <SaveProcedureControls facelets={facelets} moves={solution.moves} suggestedLabel="Verified solution" />
      </>}

      <ResultDisclosure label="solution technical details">
        <dl className={styles.technicalList}>
          <div>
            <dt><Text id="ui.solutionId" /></dt>
            <dd className="mono">{solution.solutionId}</dd>
          </div>
          <div>
            <dt><Text id="ui.solverRunId" /></dt>
            <dd className="mono">{solution.solver.solverRunId}</dd>
          </div>
          <div>
            <dt><Text id="ui.engine" /></dt>
            <dd>{solution.solver.id}</dd>
          </div>
          <div>
            <dt><Text id="ui.engineVersion" /></dt>
            <dd>{solution.solver.version}</dd>
          </div>
          <div>
            <dt><Text id="ui.adapterVersion" /></dt>
            <dd>{solution.solver.adapterVersion}</dd>
          </div>
          <div>
            <dt><Text id="ui.cacheHit" /></dt>
            <dd>{solution.solver.cacheHit ? <Text id="ui.yes" /> : <Text id="ui.no" />}</dd>
          </div>
          <div>
            <dt><Text id="ui.cacheKeyVersion" /></dt>
            <dd>{solution.solver.cacheKeyVersion}</dd>
          </div>
          <div>
            <dt><Text id="ui.solveDuration" /></dt>
            <dd>{solverDurationMs} ms</dd>
          </div>
        </dl>
      </ResultDisclosure>
    </section>
  );
}
