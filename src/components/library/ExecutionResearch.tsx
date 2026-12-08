"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ExecutionProfileControls, ExecutionTracePanel, executionProfileLabel } from "@/components/experimental-execution/ExecutionModelPanel";
import { withLibraryStorage, type SavedAlgorithm } from "@/lib/algorithm-library/algorithmLibrary";
import type { ExecutionMove } from "@/lib/cube/executionNotation";
import { executionProfileV1 } from "@/lib/experimental-execution/contracts";
import { analyzeExecutionV1 } from "@/lib/experimental-execution/simulate";
import {
  appendResearchObservation, loadResearchObservations, RESEARCH_STORAGE_KEY, type ResearchObservationV1,
} from "@/lib/experimental-execution/research";

function optionalNumber(fields: FormData, key: string) {
  const value = fields.get(key);
  return typeof value === "string" && value.trim() ? Number(value) : null;
}

export function ExecutionResearch({ entry, moves, playback }: {
  entry: SavedAlgorithm; moves: readonly ExecutionMove[]; playback: readonly string[];
}) {
  const [opened, setOpened] = useState(false);
  return <details className="library-section" onToggle={event => { if (event.currentTarget.open) setOpened(true); }}>
    <summary>Experimental execution and research observations</summary>
    {opened && <ResearchContent entry={entry} moves={moves} playback={playback} />}
  </details>;
}

function ResearchContent({ entry, moves, playback }: {
  entry: SavedAlgorithm; moves: readonly ExecutionMove[]; playback: readonly string[];
}) {
  const [profile, setProfile] = useState(() => executionProfileV1());
  const [observations, setObservations] = useState<ResearchObservationV1[]>([]);
  const [message, setMessage] = useState<{ text: string; error?: true } | null>(null);
  const [saving, setSaving] = useState(false);
  const { down, front, frameColors: colors } = entry;
  const analysis = useMemo(() => analyzeExecutionV1({ moves, playback }, { down, front, colors }, profile, true),
    [moves, playback, down, front, colors, profile]);

  useEffect(() => {
    function load() {
      try { setObservations(loadResearchObservations(window.localStorage)); }
      catch { setMessage({ error: true, text: "Could not read local research observations." }); }
    }
    function refresh(event: StorageEvent) {
      if (event.key === RESEARCH_STORAGE_KEY || event.key === null) load();
    }
    load();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const time = optionalNumber(fields, "time");
    setSaving(true);
    try {
      const entries = await withLibraryStorage(storage => appendResearchObservation(storage, entry, profile, {
        techniqueNotes: String(fields.get("notes") ?? ""),
        executionTimeMs: time === null ? null : Math.round(time * 1000),
        gripChanges: optionalNumber(fields, "grip"),
        preparationBreaks: optionalNumber(fields, "preparation"),
      }));
      setObservations(entries);
      setMessage({ text: "Research observation saved." });
      form.reset();
    } catch (error) {
      setMessage({ error: true, text: error instanceof Error ? error.message : "Could not save the observation." });
    } finally {
      setSaving(false);
    }
  }

  const forEntry = observations.filter(item => item.algorithm.id === entry.id && item.algorithm.algorithm === entry.algorithm);

  return <>
    <ExecutionProfileControls profile={profile} onChange={setProfile} />
    <ExecutionTracePanel result={analysis} />
    <form className="library-section library-edit" onSubmit={event => void save(event)}>
      <h3>Record a research observation</h3>
      <p className="library-muted">Optional browser-local notes and measurements. Enter counts only if you directly observed them. Times are self-reported and separate from Trainer statistics.</p>
      <label>Execution technique notes<textarea name="notes" rows={2} maxLength={1500} /></label>
      <label>Self-reported execution time (seconds)<input type="number" name="time" step="0.001" min="0.001" /></label>
      <label>Observed grip changes<input type="number" name="grip" step="1" min="0" /></label>
      <label>Observed preparation breaks<input type="number" name="preparation" step="1" min="0" /></label>
      <button type="submit" disabled={saving}>Record research observation</button>
    </form>
    {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
    {forEntry.length > 0 && <details>
      <summary>Saved research observations ({forEntry.length})</summary>
      <ul>{[...forEntry].reverse().map(item => <li key={item.id}>
        {new Date(item.observedAt).toLocaleString()} · {executionProfileLabel(item.profile)}
        <p>Time: {item.executionTimeMs === null ? "Unknown" : `${item.executionTimeMs / 1000} s (self-reported)`}
          {" · "}Observed grip changes: {item.gripChanges ?? "Unknown"}
          {" · "}Observed preparation breaks: {item.preparationBreaks ?? "Unknown"}
        </p>
        {item.techniqueNotes && <p>{item.techniqueNotes}</p>}
      </li>)}</ul>
    </details>}
  </>;
}
