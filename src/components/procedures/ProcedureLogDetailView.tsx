"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { ProcedureLogV1 } from "../../types/procedure-log-v1";
import {
  getProcedureLogV1,
  ProcedureLogClientErrorV1,
} from "../../lib/ui/procedureLogClientV1";
import { LocalSave } from "@/components/library/LocalSave";
import { newSolutionRecord } from "@/lib/local-library/records";
import styles from "./procedures.module.css";

export function ProcedureLogDetailContent({
  procedure,
}: Readonly<{ procedure: ProcedureLogV1 }>) {
  const { t: localize } = useLocale();
  return (
    <section aria-labelledby="procedure-detail-heading" className={styles.detailPanel}>
      <div className={styles.detailHeader}>
        <p className={styles.eyebrow}><Text id="ui.storedProcedure" /></p>
        <h2 id="procedure-detail-heading">
          {procedure.label ?? <Text id="ui.untitledProcedure" />}
        </h2>
        <p className={styles.itemMeta}><Text id="ui.savedStatus" />{" "}{new Date(procedure.createdAt).toLocaleString()}
        </p>
      </div>
      <p className={styles.detailNotice}><Text id="ui.storedProcedureNote" /></p>
      <dl className={styles.metrics}>
        <div><dt><Text id="ui.moveCount" /></dt><dd>{procedure.moveCount}</dd></div>
        <div><dt>HTM</dt><dd>{procedure.htm}</dd></div>
        <div><dt>QTM</dt><dd>{procedure.qtm}</dd></div>
      </dl>
      <dl className={styles.identity}>
        <div>
          <dt><Text id="ui.stateIdentity" /></dt>
          <dd className="mono">{procedure.cubeState.stateId}</dd>
        </div>
        <div>
          <dt><Text id="ui.cubeFormat" /></dt>
          <dd>{procedure.cubeState.format}</dd>
        </div>
      </dl>
      <h3><Text id="ui.completeMoves" /></h3>
      {procedure.moves.length === 0 ? (
        <p><Text id="ui.zeroMoves" /></p>
      ) : (
        <ol aria-label={localize("ui.savedMoves")} className={styles.moveList}>
          {procedure.moves.map((move, index) => (
            <li key={`${index}:${move}`}>
              <span className="sr-only"><Text id="ui.move" />{" "}{index + 1}: </span>{move}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

export function ProcedureLogDetailView({ id }: Readonly<{ id: string }>) {
  const { t: localize } = useLocale();
  const [procedure, setProcedure] = useState<ProcedureLogV1 | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void getProcedureLogV1(id, (input, init) =>
      fetch(input, { ...init, signal: controller.signal }))
      .then(setProcedure)
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(
          reason instanceof ProcedureLogClientErrorV1
            ? reason.message
            : "Procedure-log storage could not be reached.",
        );
      });
    return () => controller.abort();
  }, [id]);

  if (error !== null) {
    return (
      <div className={styles.errorMessage} role="alert">
        <h2><Text id="ui.procedureUnavailable" /></h2>
        <p>{error}</p>
        <Link href="/logs"><Text id="ui.backProcedures" /></Link>
      </div>
    );
  }
  if (procedure === null) {
    return <p aria-live="polite"><Text id="ui.loadingProcedure" /></p>;
  }

  return (
    <div className={styles.detailLayout}>
      <nav aria-label={localize("ui.savedProcedureNav")}>
        <Link href="/logs"><Text id="ui.allProcedures" /></Link>
      </nav>
      <ProcedureLogDetailContent procedure={procedure} />
      <LocalSave key={procedure.id} label="local.localCopy" create={() =>
        newSolutionRecord(procedure.cubeState.facelets, "pll", procedure.moves, procedure.label ?? "Procedure", "account-copy")} />
    </div>
  );
}
