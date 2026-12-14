"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ExecutionProfileControls, ExecutionTracePanel, executionProfileLabel } from "@/components/experimental-execution/ExecutionModelPanel";
import { withLibraryStorage, type SavedAlgorithm } from "@/lib/algorithm-library/algorithmLibrary";
import type { ExecutionMove } from "@/lib/cube/executionNotation";
import { executionProfileV1 } from "@/lib/experimental-execution/contracts";
import { ExecutionProfile21Controls, ExecutionTrace21Panel, profileLabel21 } from "@/components/experimental-execution/ExecutionModel21Panel";
import { MODEL_21, profile21 } from "@/lib/experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "@/lib/experimental-execution/v2_1/simulate";
import { appendResearch21, loadResearch21, RESEARCH_STORAGE_KEY_21, type ResearchObservation21 } from "@/lib/experimental-execution/v2_1/research";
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
    <summary><Text id="ui.experimentalResearch" /></summary>
    {opened && <ResearchContent entry={entry} moves={moves} playback={playback} />}
  </details>;
}

function ResearchContent({ entry, moves, playback }: {
  entry: SavedAlgorithm; moves: readonly ExecutionMove[]; playback: readonly string[];
}) {
  const {t} = useLocale();
  const [model, setModel] = useState<"v1" | "v2" | "v2.1">("v1");
  const [profileV21, setProfileV21] = useState(() => profile21());
  const [observations21, setObservations21] = useState<ResearchObservation21[]>([]);
  const useV2 = model === "v2";
  const use21 = model === "v2.1";
  const [executionV2, setExecutionV2] = useState(() => profileV2());
  const [observationsV2, setObservationsV2] = useState<ResearchObservationV2[]>([]);
  const [profile, setProfile] = useState(() => executionProfileV1());
  const [observations, setObservations] = useState<ResearchObservationV1[]>([]);
  const [message, setMessage] = useState<{ text: "execution.researchRead" | "execution.researchSave" | "execution.researchSaved"; error?: true } | null>(null);
  const [saving, setSaving] = useState(false);
  const { down, front, frameColors: colors } = entry;
  const analysis = useMemo(() => model !== "v1" ? null : analyzeExecutionV1({ moves, playback }, { down, front, colors }, profile, true),
    [model, moves, playback, down, front, colors, profile]);
  const analysisV2 = useMemo(() => useV2 ? analyzeExecutionV2({ moves, playback }, { down, front, colors }, executionV2, true) : null,
    [useV2, moves, playback, down, front, colors, executionV2]);

  const analysis21 = useMemo(() => use21 ? analyzeExecution21({ moves, playback }, { down, front, colors }, profileV21, true) : null,
    [use21, moves, playback, down, front, colors, profileV21]);
  const storageKey = use21 ? RESEARCH_STORAGE_KEY_21 : useV2 ? RESEARCH_STORAGE_KEY_V2 : RESEARCH_STORAGE_KEY;

  useEffect(() => {
    function load() {
      try {
        if (use21) setObservations21(loadResearch21(window.localStorage));
        else if (useV2) setObservationsV2(loadResearchV2(window.localStorage));
        else setObservations(loadResearchObservations(window.localStorage));
      }
      catch { setMessage({ error: true, text: "execution.researchRead" }); }
    }
    function refresh(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) load();
    }
    load();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [useV2, use21, storageKey]);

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
      if (use21) setObservations21(await withLibraryStorage(storage => appendResearch21(storage, entry, profileV21, {
        ...common, preparationEvents: optionalNumber(fields, "preparation"), driveEvents: optionalNumber(fields, "drives"),
      })));
      else if (useV2) setObservationsV2(await withLibraryStorage(storage => appendResearchV2(storage, entry, executionV2, {
        ...common, preparationEvents: optionalNumber(fields, "preparation"),
      })));
      else setObservations(await withLibraryStorage(storage => appendResearchObservation(storage, entry, profile, {
        ...common, preparationBreaks: optionalNumber(fields, "preparation"),
      })));
      setMessage({ text: "execution.researchSaved" });
      form.reset();
    } catch {
      setMessage({ error: true, text: "execution.researchSave" });
    } finally {
      setSaving(false);
    }
  }

  const records: readonly (ResearchObservation21 | ResearchObservationV2 | ResearchObservationV1)[] =
    use21 ? observations21 : useV2 ? observationsV2 : observations;
  const forEntry = records.filter(item => item.algorithm.id === entry.id && item.algorithm.algorithm === entry.algorithm);

  return <>
    <label><Text id="ui.executionModel" /><select value={model} disabled={saving} onChange={event => {
      setMessage(null);
      const value = event.target.value;
      if (value === "v1" || value === "v2" || value === "v2.1") setModel(value);
    }}><option value="v1">Stateful Execution Model v1</option><option value="v2">Evidence-grounded Execution Model v2</option>
      <option value="v2.1">Evidence-grounded Execution Model v2.1</option></select></label>
    {analysis21 ? <>
      <ExecutionProfile21Controls profile={profileV21} onChange={setProfileV21} />
      <ExecutionTrace21Panel result={analysis21} />
    </> : analysisV2 ? <>
      <ExecutionProfileV2Controls profile={executionV2} onChange={setExecutionV2} />
      <ExecutionTraceV2Panel result={analysisV2} />
    </> : analysis && <>
      <ExecutionProfileControls profile={profile} onChange={setProfile} />
      <ExecutionTracePanel result={analysis} />
    </>}
    <form key={model} className="library-section library-edit" onSubmit={event => void save(event)}>
      <h3><Text id="ui.researchObservation" /></h3>
      <p className="library-muted"><Text id="ui.researchObservationNote" /></p>
      <label><Text id="ui.techniqueNotes" /><textarea name="notes" rows={2} maxLength={1500} /></label>
      <label><Text id="ui.selfReportedTime" /><input type="number" name="time" step="0.001" min="0.001" /></label>
      <label><Text id="ui.observedRegrips" /><input type="number" name="grip" step="1" min="0" /></label>
      {use21 && <label><Text id="ui.observedDrives" /><input type="number" name="drives" step="1" min="0" /></label>}
      <label>{model !== "v1" ? <Text id="ui.observedPreparation" /> : <Text id="ui.observedBreaks" />}<input type="number" name="preparation" step="1" min="0" /></label>
      <button type="submit" disabled={saving}>Record research observation</button>
    </form>
    {message && <p role={message.error ? "alert" : "status"}>{t(message.text)}</p>}
    {forEntry.length > 0 && <details>
      <summary><Text id="ui.researchObsCount" />{forEntry.length})</summary>
      <ul>{[...forEntry].reverse().map(item => <li key={item.id}>
        {new Date(item.observedAt).toLocaleString()} · {"model" in item ? (item.model === MODEL_21 ? profileLabel21(item.profile) : profileLabelV2(item.profile)) : executionProfileLabel(item.profile)}
        <p><Text id="ui.timeField" />{" "}{item.executionTimeMs === null ? <Text id="ui.unknownLabel" /> : t("execution.reported",{seconds:item.executionTimeMs / 1000})}
          {" · "}<Text id="ui.regripsField" />{" "}{item.gripChanges ?? <Text id="ui.unknownLabel" />}
          {"driveEvents" in item && <>{" "}<Text id="ui.driveField" />{" "}{item.driveEvents ?? <Text id="ui.unknownLabel" />}</>}
          {" · "}{"model" in item ? <Text id="ui.observedPreparation" /> : <Text id="ui.observedBreaks" />}: {
            ("model" in item ? item.preparationEvents : item.preparationBreaks) ?? <Text id="ui.unknownLabel" />}
        </p>
        {item.techniqueNotes && <p>{item.techniqueNotes}</p>}
      </li>)}</ul>
    </details>}
  </>;
}
