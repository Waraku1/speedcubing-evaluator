"use client";
import { Text } from "@/components/i18n/Locale";

import Link from "next/link";
import { signIn } from "next-auth/react";
import { useId, useState } from "react";

import type { MoveV1 } from "../../types/solver-v1";
import {
  createProcedureLogV1,
  ProcedureLogClientErrorV1,
} from "../../lib/ui/procedureLogClientV1";
import { useSavedAnalysisAuth } from "../saved/SavedAnalysisAuthContext";
import styles from "./procedures.module.css";

type SaveProcedureControlsProps = Readonly<{
  facelets: string;
  moves: readonly MoveV1[];
  suggestedLabel?: string;
}>;

export function SaveProcedureControls({
  facelets,
  moves,
  suggestedLabel = "",
}: SaveProcedureControlsProps) {
  const authenticated = useSavedAnalysisAuth();
  const labelId = useId();
  const [label, setLabel] = useState(suggestedLabel);
  const [status, setStatus] = useState<
    "IDLE" | "SAVING" | "SUCCESS" | "ERROR"
  >("IDLE");
  const [saved, setSaved] = useState<Readonly<{
    id: string;
    moveCount: number;
    htm: number;
    qtm: number;
  }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const characterCount = Array.from(label.trim()).length;

  if (!authenticated) {
    return (
      <div className={styles.saveControl} data-testid="save-procedure-control">
        <p className={styles.saveTitle}><Text id="ui.saveProcedure" /></p>
        <p className={styles.saveCopy}><Text id="ui.procedureSignIn" /></p>
        <div className={styles.actions}>
          <button
            className={styles.secondaryButton}
            onClick={() => void signIn("github", { callbackUrl: "/" })}
            type="button"
          ><Text id="ui.signInSaveProcedure" /></button>
        </div>
      </div>
    );
  }

  async function save(): Promise<void> {
    if (status === "SAVING" || characterCount > 120) return;
    setStatus("SAVING");
    setSaved(null);
    setError(null);
    try {
      const procedure = await createProcedureLogV1({
        facelets,
        moves,
        ...(label.trim() === "" ? {} : { label }),
      });
      setSaved({
        id: procedure.id,
        moveCount: procedure.moveCount,
        htm: procedure.htm,
        qtm: procedure.qtm,
      });
      setStatus("SUCCESS");
    } catch (reason) {
      setError(
        reason instanceof ProcedureLogClientErrorV1
          ? reason.message
          : "Procedure-log storage could not be reached.",
      );
      setStatus("ERROR");
    }
  }

  return (
    <div className={styles.saveControl} data-testid="save-procedure-control">
      <p className={styles.saveTitle}><Text id="ui.saveProcedure" /></p>
      <p className={styles.saveCopy}><Text id="ui.procedureMetrics" /></p>
      <label className={styles.field} htmlFor={labelId}><Text id="ui.optionalLabel" /><input
          aria-describedby={`${labelId}-count`}
          disabled={status === "SAVING"}
          id={labelId}
          onChange={(event) => setLabel(event.target.value)}
          value={label}
        />
      </label>
      <p
        className={characterCount > 120 ? styles.fieldError : styles.fieldHint}
        id={`${labelId}-count`}
      >
        {characterCount}{" "}<Text id="ui.labelLength" /></p>
      <div className={styles.actions}>
        <button
          className={styles.primaryButton}
          disabled={status === "SAVING" || characterCount > 120}
          onClick={() => void save()}
          type="button"
        >
          {status === "SAVING" ? <Text id="ui.savingProcedure" /> : <Text id="ui.saveProcedure" />}
        </button>
        <Link href="/logs"><Text id="ui.viewProcedures" /></Link>
      </div>
      <div aria-live="polite">
        {status === "SUCCESS" && saved !== null ? (
          <p className={`${styles.feedback} ${styles.successMessage}`}><Text id="ui.serverMetrics" />{" "}{saved.moveCount} moves · {saved.htm} HTM · {saved.qtm} QTM. {" "}
            <Link href={`/logs/${saved.id}`}><Text id="ui.openProcedure" /></Link>
          </p>
        ) : null}
        {status === "ERROR" && error !== null ? (
          <p className={`${styles.feedback} ${styles.errorMessage}`} role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
