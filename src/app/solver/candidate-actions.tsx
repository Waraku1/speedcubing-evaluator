"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import type { MessageKey } from "@/lib/i18n/messages";
import Link from "next/link";
import { useState } from "react";
import type { SubstepCandidate } from "@/lib/cfop-solver/substep-types";

export type SaveCandidate = (candidate: SubstepCandidate) => Promise<{ entry: { id: string }; duplicate: boolean }>;

export function CandidateActions({ candidate, save, fixedFrame, select, selected }: {
  candidate: SubstepCandidate; save?: SaveCandidate; fixedFrame?: boolean;
  select?: () => void; selected?: boolean;
}) {
  const { t: localize } = useLocale();
  const [feedback, setFeedback] = useState<{ text: MessageKey; id?: string; error?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(candidate.algorithm);
      setFeedback({ text: "product.copyOk" });
    } catch {
      setFeedback({ text: "product.copyFailed", error: true });
    }
  }
  async function store() {
    if (!save) return;
    setSaving(true);
    try {
      const { entry, duplicate } = await save(candidate);
      setFeedback({ text: duplicate ? "execution.duplicate" : "local.saved", id: entry.id });
    } catch {
      setFeedback({ text: "local.storageError", error: true });
    } finally {
      setSaving(false);
    }
  }
  const key = feedback?.id ? (fixedFrame ? "method:" : "") + feedback.id : null;
  return <div>
    <div className="candidate-actions">
      {select && <button type="button" onClick={select} aria-pressed={selected}><Text id="ui.playAnalyse" /></button>}
      <button type="button" onClick={() => void copy()} aria-label={localize("execution.copy",{moves:candidate.algorithm})}><Text id="ui.copy" /></button>
      {save && <button type="button" aria-label={localize("ui.saveAlgorithmAria")} onClick={() => void store()} disabled={saving}><Text id="ui.save" /></button>}
    </div>
    {feedback && <p className="candidate-feedback" role={feedback.error ? "alert" : "status"}>
      {localize(feedback.text)} {key && <>
        <Link href={`/library#${key}`}><Text id="ui.openLibrary" /></Link>
        <Link href={`/library#practice:${key}`}><Text id="ui.practice" /></Link>
      </>}
    </p>}
  </div>;
}
