"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { VerifiedPlayback } from "@/components/playback/VerifiedPlayback";
import { Text, useLocale } from "@/components/i18n/Locale";
import { CubeNet } from "@/components/cube/CubeNet";
import {
  attemptDurationMs, LEARNING_STATUSES, replaySavedAlgorithm, setupSequence,
  type LearningStatus, type SavedAlgorithm,
} from "@/lib/algorithm-library/algorithmLibrary";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "@/lib/cfop-solver/substep-reference-model";
import { CUBE_FACES, executionCounts, isSliceMove, type ExecutionMove } from "@/lib/cube/executionNotation";
import { replayMethodAlgorithm, stageLabel, type LibraryAlgorithm } from "@/lib/algorithm-library/methodLibrary";
import { MethodExecutionControls, MethodExecutionTrace, useMethodExecution } from "@/components/experimental-execution/MethodExecution";
import { ExecutionResearch } from "./ExecutionResearch";
import { CUBE_DRAFT_FACE_NAMES_V1 } from "@/lib/ui/cubeDraftV1";

function seconds(ms: number) {
  return (ms / 1000).toFixed(3) + " s";
}

export function PracticeStats({ progress, full = false }: { progress: SavedAlgorithm["progress"]; full?: boolean }) {
  return <p className="library-muted">
    {progress.successes} / {progress.attempts}{" "}<Text id="ui.successes" />{" "}{progress.timedSuccesses}
    {" · "}<Text id="ui.best" />{" "}{progress.bestTimeMs === null ? "—" : seconds(progress.bestTimeMs)}
    {full && <>{" "}<Text id="ui.latestTrial" />{" "}{progress.latestAttemptAt
      ? new Date(progress.latestAttemptAt).toLocaleString()
      : "—"}</>}
  </p>;
}

function Frame({ entry }: { entry: LibraryAlgorithm }) {
  return <p><Text id="ui.frameDown" />{" "}{CUBE_DRAFT_FACE_NAMES_V1[entry.down]} ({entry.down}<Text id="ui.frameFront" />{" "}{CUBE_DRAFT_FACE_NAMES_V1[entry.front]} ({entry.front})</p>;
}

function StateNet({ entry, state, label }: { entry: LibraryAlgorithm; state: string; label: string }) {
  const inputColors = CUBE_FACES.map(face => entry.frameColors[face]);
  const facelets = Array.from(state, token => inputColors[CUBE_FACES.findIndex(face => face === token)]).join("");
  return <div className="library-state">
    <CubeNet state={state} frame={entry.frameColors} label={label} />
    <code className="library-notation">{facelets}</code>
  </div>;
}

function AlgorithmPlayback({ entry, moves, states }: {
  entry: LibraryAlgorithm; moves: readonly ExecutionMove[]; states: readonly string[];
}) {
  const [step, setStep] = useState(0);
  return <div className="library-section">
    <h3><Text id="playback.title" /></h3>
    <VerifiedPlayback key={entry.algorithm} states={states} moves={moves} frame={entry.frameColors}
      position={step} seek={setStep} fixedFrame={"goal" in entry} />
  </div>;
}

export function ReferenceEstimates({ moves, sliceDemand }: { moves: readonly ExecutionMove[]; sliceDemand?: boolean }) {
  const [ownSetting, setExperimental] = useState(false);
  const experimental = sliceDemand ?? ownSetting;
  const hasSlices = moves.some(isSliceMove);
  const result = useMemo(() => analyzeSubstep(moves, experimental ? EXPERIMENTAL_SLICE_PROFILE_V1 : undefined), [moves, experimental]);
  return <div className="library-section">
    <h3><Text id="ui.referenceEstimates" /></h3>
    <p className="library-muted"><Text id="ui.referenceNote" /></p>
    {hasSlices && sliceDemand === undefined && <label className="library-checkbox">
      <input type="checkbox" checked={experimental} onChange={event => setExperimental(event.target.checked)} /><Text id="ui.experimentalSlices" /></label>}
    {result.status === "unsupported"
      ? <p><Text id="ui.missingEstimate" />{" "}<code>{result.moves.join(", ")}</code>.</p>
      : <dl className="library-estimates">
        <div><dt><Text id="ui.finger" /></dt><dd>{result.totals.fingerDemand.toFixed(3)}</dd></div>
        <div><dt><Text id="ui.grip" /></dt><dd>{result.totals.gripDemand.toFixed(3)}</dd></div>
        <div><dt><Text id="ui.orientation" /></dt><dd>{result.totals.orientationDemand.toFixed(3)}</dd></div>
        <div><dt><Text id="ui.continuity" /></dt><dd>{result.totals.continuityDemand.toFixed(3)}</dd></div>
      </dl>}
  </div>;
}

export function AlgorithmDetail({ savedModel, entry, onSave, onPractice, onBack }: {
  savedModel?:string; entry: LibraryAlgorithm;
  onSave: (name: string, notes: string, status: LearningStatus) => Promise<boolean>;
  onPractice: () => void;
  onBack: () => void;
}) {
  const { playback, moves } = useMemo(() => "goal" in entry ? replayMethodAlgorithm(entry) : replaySavedAlgorithm(entry), [entry]);
  const counts = executionCounts(moves);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const status = LEARNING_STATUSES.find(option => option === fields.get("status"));
    if (status) void onSave(String(fields.get("name")), String(fields.get("notes")), status);
  }

  return <section className="library-panel" aria-labelledby="algorithm-title">
    <div className="library-heading">
      <h2 id="algorithm-title">{entry.name}</h2>
      <div className="library-actions">
        <button type="button" className="library-primary" onClick={onPractice}><Text id="ui.startPractice" /></button>
        <button type="button" onClick={onBack}><Text id="ui.closePlayback" /></button>
      </div>
    </div>
    <p className="library-muted">
      {stageLabel(entry)}{entry.slot && ` · ${entry.slot} slot`} · {counts.turnCount} turns · {counts.actionCount}{" "}<Text id="ui.totalActions" />{entry.auf && ` · Final AUF ${entry.auf}`}
    </p>
    <p className="library-muted">{counts.outerCount}{" "}<Text id="ui.totalOuter" />{" "}{counts.sliceCount}{" "}<Text id="ui.totalSlice" />{" "}{counts.wideCount}{" "}<Text id="ui.totalWide" />{" "}{counts.rotationCount}{" "}<Text id="ui.totalRotations" /></p>
    <code className="library-notation">{entry.algorithm}</code>
    <Frame entry={entry} />
    <PracticeStats progress={entry.progress} full />
    <AlgorithmPlayback entry={entry} states={playback} moves={moves} />
    <MethodReanalysis savedModel={savedModel} entry={entry} moves={moves} playback={playback} />
    {!("goal" in entry) && <>
      <ExecutionResearch entry={entry} moves={moves} playback={playback} />
    </>}
    <form className="library-section library-edit" onSubmit={save}>
      <h3><Text id="ui.editAlgorithm" /></h3>
      <label><Text id="ui.name" /><input name="name" required defaultValue={entry.name} /></label>
      <label><Text id="ui.notes" /><textarea name="notes" rows={3} defaultValue={entry.notes} /></label>
      <label><Text id="ui.learningStatus" /><select name="status" defaultValue={entry.progress.status}>
        {LEARNING_STATUSES.map(status => <option key={status}>{status}</option>)}
      </select></label>
      <button type="submit"><Text id="ui.saveChanges" /></button>
    </form>
  </section>;
}

function MethodReanalysis({ savedModel, entry, moves, playback }: {
  savedModel?:string;
  entry: LibraryAlgorithm; moves: readonly ExecutionMove[]; playback: readonly string[];
}) {
  const { t: localize } = useLocale();
  const options = useMethodExecution(savedModel);
  const frame = useMemo(() => ({ down: entry.down, front: entry.front, colors: entry.frameColors }), [entry]);
  const replay = useMemo(() => ({ moves, playback }), [moves, playback]);
  return <details className="library-section">
    <summary><Text id="ui.reanalysis" /></summary>
    <MethodExecutionControls options={options} label={localize("ui.executionModel")} />
    {options.model === "legacy" ? <ReferenceEstimates moves={moves} sliceDemand={options.sliceDemand} />
      : <MethodExecutionTrace replay={replay} frame={frame} profile={options.profile} />}
  </details>;
}

type Attempt =
  | { phase: "ready" }
  | { phase: "timing"; started: number }
  | { phase: "report"; elapsed: number | null }
  | { phase: "recorded"; success: boolean; elapsed: number | null };

export function AlgorithmPractice({ entry, onRecord, onBack }: {
  entry: LibraryAlgorithm;
  onRecord: (success: boolean, elapsed: number | null) => Promise<boolean>;
  onBack: () => void;
}) {
  const { t: localize } = useLocale();
  const { moves, playback } = useMemo(() => "goal" in entry ? replayMethodAlgorithm(entry) : replaySavedAlgorithm(entry), [entry]);
  const [attempt, setAttempt] = useState<Attempt>({ phase: "ready" });
  const [displayMs, setDisplayMs] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (attempt.phase !== "timing") return;
    const interval = window.setInterval(() => {
      setDisplayMs(performance.now() - attempt.started);
    }, 40);
    return () => window.clearInterval(interval);
  }, [attempt]);

  function reset() {
    setAttempt({ phase: "ready" });
    setDisplayMs(0);
    setRevealed(false);
  }

  async function record(success: boolean) {
    if (attempt.phase !== "report" || saving) return;
    setSaving(true);
    try {
      if (await onRecord(success, attempt.elapsed)) {
        setAttempt({ phase: "recorded", success, elapsed: attempt.elapsed });
      }
    } finally {
      setSaving(false);
    }
  }

  return <section className="library-panel library-practice" aria-labelledby="practice-title">
    <div className="library-heading">
      <h2 id="practice-title"><Text id="ui.practiceTitle" /></h2>
      <button type="button" onClick={onBack}><Text id="ui.backLibrary" /></button>
    </div>
    <Frame entry={entry} />
    <p><Text id="ui.practiceSetup" /></p>
    <StateNet entry={entry} state={entry.playbackStart} label={localize("ui.practiceState")} />
    {attempt.phase === "ready" && <details className="library-section">
      <summary><Text id="ui.optionalSetup" /></summary>
      <p><Text id="ui.setupNote" /></p>
      <StateNet entry={entry} state={playback[playback.length - 1]} label={localize("ui.practiceFinal")} />
      <code className="library-notation">{setupSequence(moves)}</code>
    </details>}
    <div className="library-section">
      <p className="library-muted"><Text id="ui.practiceTiming" /></p>
      {attempt.phase === "ready" && <div className="library-actions">
        <button type="button" className="library-primary" onClick={() => setAttempt({ phase: "timing", started: performance.now() })}><Text id="ui.startTimer" /></button>
        <button type="button" onClick={() => setAttempt({ phase: "report", elapsed: null })}><Text id="ui.untimedPractice" /></button>
      </div>}
      {attempt.phase === "timing" && <div className="library-actions">
        <span className="library-clock">{seconds(displayMs)}</span>
        <button type="button" className="library-primary" onClick={() => setAttempt({
          phase: "report", elapsed: attemptDurationMs(attempt.started, performance.now()),
        })}><Text id="ui.stopTimer" /></button>
        <button type="button" onClick={reset}><Text id="ui.resetTimer" /></button>
      </div>}
      {attempt.phase === "report" && <>
        <p>{attempt.elapsed === null ? <Text id="ui.untimedAttempt" /> : `Time ${seconds(attempt.elapsed)}`}<Text id="ui.trialOutcome" /></p>
        <div className="library-actions">
          <button type="button" disabled={saving} onClick={() => void record(true)}><Text id="ui.recordSuccess" /></button>
          <button type="button" disabled={saving} onClick={() => void record(false)}><Text id="ui.recordFailure" /></button>
          <button type="button" disabled={saving} onClick={reset}>{attempt.elapsed === null ? <Text id="ui.abandonTrial" /> : <Text id="ui.resetTimer" />}</button>
        </div>
      </>}
      {attempt.phase === "recorded" && <>
        <p>{attempt.success ? <Text id="ui.successRecorded" /> : <Text id="ui.failureRecorded" />}{attempt.elapsed === null ? <Text id="ui.untimed" /> : ` · ${seconds(attempt.elapsed)}`}</p>
        <PracticeStats progress={entry.progress} full />
        <div className="library-actions">
          <button type="button" aria-expanded={revealed} onClick={() => setRevealed(!revealed)}>{revealed ? <Text id="ui.hideAlgorithm" /> : <Text id="ui.revealAlgorithm" />}</button>
          <button type="button" className="library-primary" onClick={reset}><Text id="ui.practiceAgain" /></button>
        </div>
        {revealed && <>
          <code className="library-notation">{entry.algorithm}</code>
          <AlgorithmPlayback entry={entry} states={playback} moves={moves} />
        </>}
      </>}
    </div>
  </section>;
}
