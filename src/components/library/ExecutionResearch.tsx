"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ExecutionProfileControls, ExecutionTracePanel, executionProfileLabel } from "@/components/experimental-execution/ExecutionModelPanel";
import { withLibraryStorage, type SavedAlgorithm } from "@/lib/algorithm-library/algorithmLibrary";
import type { ExecutionMove } from "@/lib/cube/executionNotation";
import { executionProfileV1 } from "@/lib/experimental-execution/contracts";
import { ExecutionProfileV2Controls, ExecutionTraceV2Panel, profileLabelV2 } from "@/components/experimental-execution/ExecutionModelV2Panel";
import { profileV2 } from "@/lib/experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "@/lib/experimental-execution/v2/simulate";
import { appendResearchV2, loadResearchV2, RESEARCH_STORAGE_KEY_V2, type ResearchObservationV2 } from "@/lib/experimental-execution/v2/research";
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
  const [useV2, setUseV2] = useState(false);
  const [executionV2, setExecutionV2] = useState(() => profileV2());
  const [observationsV2, setObservationsV2] = useState<ResearchObservationV2[]>([]);
  const [profile, setProfile] = useState(() => executionProfileV1());
  const [observations, setObservations] = useState<ResearchObservationV1[]>([]);
  const [message, setMessage] = useState<{ text: string; error?: true } | null>(null);
  const [saving, setSaving] = useState(false);
  const { down, front, frameColors: colors } = entry;
  const analysis = useMemo(() => useV2 ? null : analyzeExecutionV1({ moves, playback }, { down, front, colors }, profile, true),
    [useV2, moves, playback, down, front, colors, profile]);
  const analysisV2 = useMemo(() => useV2 ? analyzeExecutionV2({ moves, playback }, { down, front, colors }, executionV2, true) : null,
    [useV2, moves, playback, down, front, colors, executionV2]);

  useEffect(() => {
    function load() {
      try {
        if (useV2) setObservationsV2(loadResearchV2(window.localStorage));
        else setObservations(loadResearchObservations(window.localStorage));
      }
      catch { setMessage({ error: true, text: "Could not read local research observations." }); }
    }
    function refresh(event: StorageEvent) {
      if (event.key === (useV2 ? RESEARCH_STORAGE_KEY_V2 : RESEARCH_STORAGE_KEY) || event.key === null) load();
    }
    load();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [useV2]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const time = optionalNumber(fields, "time");
    setSaving(true);
    try {
      const common = {
        techniqueNotes: String(fields.get("notes") ?? ""),
        executionTimeMs: time === null ? null : Math.round(time * 1000),
        gripChanges: optionalNumber(fields, "grip"),
      };
      if (useV2) setObservationsV2(await withLibraryStorage(storage => appendResearchV2(storage, entry, executionV2, {
        ...common, preparationEvents: optionalNumber(fields, "preparation"),
      })));
      else setObservations(await withLibraryStorage(storage => appendResearchObservation(storage, entry, profile, {
        ...common, preparationBreaks: optionalNumber(fields, "preparation"),
      })));
      setMessage({ text: "Research observation saved." });
      form.reset();
    } catch (error) {
      setMessage({ error: true, text: error instanceof Error ? error.message : "Could not save the observation." });
    } finally {
      setSaving(false);
    }
  }

  const records: readonly (ResearchObservationV2 | ResearchObservationV1)[] = useV2 ? observationsV2 : observations;
  const forEntry = records.filter(item => item.algorithm.id === entry.id && item.algorithm.algorithm === entry.algorithm);

  return <>
    <label>Execution model<select value={useV2 ? "v2" : "v1"} disabled={saving} onChange={event => {
      setMessage(null);
      setUseV2(event.target.value === "v2");
    }}><option value="v1">Stateful Execution Model v1</option><option value="v2">Evidence-grounded Execution Model v2</option></select></label>
    {analysisV2 ? <>
      <ExecutionProfileV2Controls profile={executionV2} onChange={setExecutionV2} />
      <ExecutionTraceV2Panel result={analysisV2} />
    </> : analysis && <>
      <ExecutionProfileControls profile={profile} onChange={setProfile} />
      <ExecutionTracePanel result={analysis} />
    </>}
    <form key={useV2 ? "v2" : "v1"} className="library-section library-edit" onSubmit={event => void save(event)}>
      <h3>Record a research observation</h3>
      <p className="library-muted">Optional browser-local notes and measurements. Enter counts only if you directly observed them. Times are self-reported and separate from Trainer statistics.</p>
      <label>Execution technique notes<textarea name="notes" rows={2} maxLength={1500} /></label>
      <label>Self-reported execution time (seconds)<input type="number" name="time" step="0.001" min="0.001" /></label>
      <label>Observed grip changes<input type="number" name="grip" step="1" min="0" /></label>
      <label>{useV2 ? "Observed preparation events" : "Observed preparation breaks"}<input type="number" name="preparation" step="1" min="0" /></label>
      <button type="submit" disabled={saving}>Record research observation</button>
    </form>
    {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
    {forEntry.length > 0 && <details>
      <summary>Saved research observations ({forEntry.length})</summary>
      <ul>{[...forEntry].reverse().map(item => <li key={item.id}>
        {new Date(item.observedAt).toLocaleString()} · {"model" in item ? profileLabelV2(item.profile) : executionProfileLabel(item.profile)}
        <p>Time: {item.executionTimeMs === null ? "Unknown" : `${item.executionTimeMs / 1000} s (self-reported)`}
          {" · "}Observed grip changes: {item.gripChanges ?? "Unknown"}
          {" · "}{"model" in item ? "Observed preparation events" : "Observed preparation breaks"}: {
            ("model" in item ? item.preparationEvents : item.preparationBreaks) ?? "Unknown"}
        </p>
        {item.techniqueNotes && <p>{item.techniqueNotes}</p>}
      </li>)}</ul>
    </details>}
  </>;
}
