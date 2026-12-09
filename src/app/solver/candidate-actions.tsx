"use client";

import Link from "next/link";
import { useState } from "react";
import type { SubstepCandidate } from "@/lib/cfop-solver/substep-types";

export type SaveCandidate = (candidate: SubstepCandidate) => Promise<{ entry: { id: string }; duplicate: boolean }>;

export function CandidateActions({ candidate, save, fixedFrame, select, selected }: {
  candidate: SubstepCandidate; save: SaveCandidate; fixedFrame?: boolean;
  select?: () => void; selected?: boolean;
}) {
  const [feedback, setFeedback] = useState<{ text: string; id?: string; error?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(candidate.algorithm);
      setFeedback({ text: "手順をコピーしました。" });
    } catch {
      setFeedback({ text: "自動コピーできませんでした。手順を選択してコピーしてください。", error: true });
    }
  }
  async function store() {
    setSaving(true);
    try {
      const { entry, duplicate } = await save(candidate);
      setFeedback({ text: duplicate ? "すでに Library に保存されています。" : "このブラウザーに保存しました。", id: entry.id });
    } catch (error) {
      setFeedback({ text: error instanceof Error ? error.message : "手順を保存できませんでした。", error: true });
    } finally {
      setSaving(false);
    }
  }
  const key = feedback?.id ? (fixedFrame ? "method:" : "") + feedback.id : null;
  return <div>
    <div className="candidate-actions">
      {select && <button type="button" onClick={select} aria-pressed={selected}>再生・分析</button>}
      <button type="button" onClick={() => void copy()} aria-label={`${candidate.algorithm} をコピー`}>コピー</button>
      <button type="button" aria-label="Save algorithm" onClick={() => void store()} disabled={saving}>保存</button>
    </div>
    {feedback && <p className="candidate-feedback" role={feedback.error ? "alert" : "status"}>
      {feedback.text} {key && <>
        <Link href={`/library#${key}`} lang="en">Open in Library</Link>
        <Link href={`/library#practice:${key}`}>練習を始める</Link>
      </>}
    </p>}
  </div>;
}
