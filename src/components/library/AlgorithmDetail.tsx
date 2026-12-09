"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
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
    {progress.successes} / {progress.attempts} successful · Timed successes {progress.timedSuccesses}
    {" · "}Best {progress.bestTimeMs === null ? "—" : seconds(progress.bestTimeMs)}
    {full && <> · Latest attempt {progress.latestAttemptAt
      ? new Date(progress.latestAttemptAt).toLocaleString()
      : "—"}</>}
  </p>;
}

function Frame({ entry }: { entry: LibraryAlgorithm }) {
  return <p>Solving orientation · Down {CUBE_DRAFT_FACE_NAMES_V1[entry.down]} ({entry.down}) · Front {CUBE_DRAFT_FACE_NAMES_V1[entry.front]} ({entry.front})</p>;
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
    <h3>Playback</h3>
    <StateNet entry={entry} state={states[step]} label={step === 0 ? "Starting cube state" : `Cube after action ${step}`} />
    <p aria-live="polite">
      {step === 0 ? "Starting state" : `${step} / ${moves.length} · ${moves[step - 1]}`}
    </p>
    <div className="library-actions">
      <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>Previous action</button>
      <button type="button" disabled={step === moves.length} onClick={() => setStep(step + 1)}>Next action</button>
      <button type="button" disabled={step === 0} onClick={() => setStep(0)}>Back to start</button>
    </div>
  </div>;
}

export function ReferenceEstimates({ moves, sliceDemand }: { moves: readonly ExecutionMove[]; sliceDemand?: boolean }) {
  const [ownSetting, setExperimental] = useState(false);
  const experimental = sliceDemand ?? ownSetting;
  const hasSlices = moves.some(isSliceMove);
  const result = useMemo(() => analyzeSubstep(moves, experimental ? EXPERIMENTAL_SLICE_PROFILE_V1 : undefined), [moves, experimental]);
  return <div className="library-section">
    <h3>Model-based reference estimates</h3>
    <p className="library-muted">For comparing algorithms. Canonical DomainDemandV1 is a separate artifact.</p>
    {hasSlices && sliceDemand === undefined && <label className="library-checkbox">
      <input type="checkbox" checked={experimental} onChange={event => setExperimental(event.target.checked)} />
      Experimental Slice Demand · uncalibrated slice-demand-v1
    </label>}
    {result.status === "unsupported"
      ? <p>Complete numerical comparison is unavailable. Actions without a reference model: <code>{result.moves.join(", ")}</code>.</p>
      : <dl className="library-estimates">
        <div><dt>Finger</dt><dd>{result.totals.fingerDemand.toFixed(3)}</dd></div>
        <div><dt>Grip</dt><dd>{result.totals.gripDemand.toFixed(3)}</dd></div>
        <div><dt>Orientation</dt><dd>{result.totals.orientationDemand.toFixed(3)}</dd></div>
        <div><dt>Continuity</dt><dd>{result.totals.continuityDemand.toFixed(3)}</dd></div>
      </dl>}
  </div>;
}

export function AlgorithmDetail({ entry, onSave, onPractice, onBack }: {
  entry: LibraryAlgorithm;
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
        <button type="button" className="library-primary" onClick={onPractice}>Start practice</button>
        <button type="button" onClick={onBack}>Close playback</button>
      </div>
    </div>
    <p className="library-muted">
      {stageLabel(entry)}{entry.slot && ` · ${entry.slot} slot`} · {counts.turnCount} turns · {counts.actionCount} actions
      {entry.auf && ` · Final AUF ${entry.auf}`}
    </p>
    <p className="library-muted">{counts.outerCount} outer · {counts.sliceCount} slice · {counts.wideCount} wide · {counts.rotationCount} rotations</p>
    <code className="library-notation">{entry.algorithm}</code>
    <Frame entry={entry} />
    <PracticeStats progress={entry.progress} full />
    <AlgorithmPlayback entry={entry} states={playback} moves={moves} />
    {"goal" in entry ? <MethodReanalysis entry={entry} moves={moves} playback={playback} /> : <>
      <ReferenceEstimates moves={moves} />
      <ExecutionResearch entry={entry} moves={moves} playback={playback} />
    </>}
    <form className="library-section library-edit" onSubmit={save}>
      <h3>Edit algorithm</h3>
      <label>Name<input name="name" required defaultValue={entry.name} /></label>
      <label>Notes<textarea name="notes" rows={3} defaultValue={entry.notes} /></label>
      <label>Learning status<select name="status" defaultValue={entry.progress.status}>
        {LEARNING_STATUSES.map(status => <option key={status}>{status}</option>)}
      </select></label>
      <button type="submit">Save changes</button>
    </form>
  </section>;
}

function MethodReanalysis({ entry, moves, playback }: {
  entry: Extract<LibraryAlgorithm, { goal: unknown }>; moves: readonly ExecutionMove[]; playback: readonly string[];
}) {
  const options = useMethodExecution();
  const frame = useMemo(() => ({ down: entry.down, front: entry.front, colors: entry.frameColors }), [entry]);
  const replay = useMemo(() => ({ moves, playback }), [moves, playback]);
  return <details className="library-section">
    <summary>Execution reanalysis</summary>
    <MethodExecutionControls options={options} label="Execution model" />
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
      <h2 id="practice-title">Practice algorithm</h2>
      <button type="button" onClick={onBack}>Back to library</button>
    </div>
    <Frame entry={entry} />
    <p>Prepare your cube to match this starting state.</p>
    <StateNet entry={entry} state={entry.playbackStart} label="Required practice starting state" />
    {attempt.phase === "ready" && <details className="library-section">
      <summary>Optional setup sequence</summary>
      <p>Match this exact final reference state and hold it as shown. Apply the inverse sequence below to reach the required practice starting state above.</p>
      <StateNet entry={entry} state={playback[playback.length - 1]} label="Final reference state to use before applying the inverse" />
      <code className="library-notation">{setupSequence(moves)}</code>
    </details>}
    <div className="library-section">
      <p className="library-muted">Attempts are self-reported. The timer measures elapsed time.</p>
      {attempt.phase === "ready" && <div className="library-actions">
        <button type="button" className="library-primary" onClick={() => setAttempt({ phase: "timing", started: performance.now() })}>Start timer</button>
        <button type="button" onClick={() => setAttempt({ phase: "report", elapsed: null })}>Practice untimed</button>
      </div>}
      {attempt.phase === "timing" && <div className="library-actions">
        <span className="library-clock">{seconds(displayMs)}</span>
        <button type="button" className="library-primary" onClick={() => setAttempt({
          phase: "report", elapsed: attemptDurationMs(attempt.started, performance.now()),
        })}>Stop timer</button>
        <button type="button" onClick={reset}>Reset timer</button>
      </div>}
      {attempt.phase === "report" && <>
        <p>{attempt.elapsed === null ? "Untimed attempt" : `Time ${seconds(attempt.elapsed)}`}. How did the attempt go?</p>
        <div className="library-actions">
          <button type="button" disabled={saving} onClick={() => void record(true)}>Record success</button>
          <button type="button" disabled={saving} onClick={() => void record(false)}>Record failure</button>
          <button type="button" disabled={saving} onClick={reset}>{attempt.elapsed === null ? "Abandon attempt" : "Reset timer"}</button>
        </div>
      </>}
      {attempt.phase === "recorded" && <>
        <p>{attempt.success ? "Success recorded" : "Failure recorded"}{attempt.elapsed === null ? " · untimed" : ` · ${seconds(attempt.elapsed)}`}</p>
        <PracticeStats progress={entry.progress} full />
        <div className="library-actions">
          <button type="button" aria-expanded={revealed} onClick={() => setRevealed(!revealed)}>{revealed ? "Hide algorithm" : "Reveal algorithm"}</button>
          <button type="button" className="library-primary" onClick={reset}>Practice again</button>
        </div>
        {revealed && <>
          <code className="library-notation">{entry.algorithm}</code>
          <AlgorithmPlayback entry={entry} states={playback} moves={moves} />
        </>}
      </>}
    </div>
  </section>;
}
