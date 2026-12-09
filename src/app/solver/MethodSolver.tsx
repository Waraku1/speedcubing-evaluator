"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { MethodExecutionControls, MethodExecutionTrace, useMethodExecution } from "@/components/experimental-execution/MethodExecution";
import { METHOD_LIBRARY_KEY, saveMethodCandidate } from "@/lib/algorithm-library/methodLibrary";
import { withLibraryStorage } from "@/lib/algorithm-library/algorithmLibrary";
import { ALL_F2L_SLOTS, isF2LSlotSolved, type F2LSlot } from "@/lib/cfop-solver/detection";
import { DEFAULT_EXTRA_TURNS, type SearchStrategy, type SubstepCandidate, type SubstepMessage } from "@/lib/cfop-solver/substep-types";
import { CUBE_FACES, OPPOSITE, type CubeFace } from "@/lib/cube/executionNotation";
import { absoluteColors, centerKey, type InputBasis } from "@/lib/goal-search/physical";
import { GOALS, GOAL_VERSION, prepareGoal, type FixedInput, type GoalId, type Method } from "@/lib/goal-search/registry";
import { comparisonForGoal, SEARCH_BUDGET, type GoalRequest, type GoalResult } from "@/lib/goal-search/search";
import { DemandDetails, SubstepResults } from "./substep-results";
import { PlaybackControls } from "./playback-controls";

export function MethodSolver({ method, initialFacelets, selector }: { method: Method; initialFacelets: string; selector: ReactNode }) {
  const stages = GOALS.filter(descriptor => descriptor.method === method);
  const [stage, setStage] = useState<GoalId>(stages[0].id);
  const [facelets, setFacelets] = useState(initialFacelets);
  const [basis, setBasis] = useState<InputBasis>("canonical");
  const [down, setDown] = useState<CubeFace>("D");
  const [front, setFront] = useState<CubeFace>("F");
  const [slot, setSlot] = useState<F2LSlot>("FR");
  const [depth, setDepth] = useState<GoalRequest["depth"]>("standard");
  const [strategy, setStrategy] = useState<SearchStrategy>("shortest");
  const [extra, setExtra] = useState<number | undefined>();
  const [result, setResult] = useState<GoalResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<SubstepCandidate | null>(null);
  const [position, setPosition] = useState(0);
  const [handoff, setHandoff] = useState("");
  const execution = useMethodExecution();
  const worker = useRef<Worker | null>(null);
  const descriptor = stages.find(item => item.id === stage)!;
  const input = useMemo<FixedInput>(() => ({
    facelets: facelets.trim().toUpperCase(), goal: { method, id: stage, version: GOAL_VERSION }, basis, down, front,
    slot: stage === "zz-f2l" ? slot : null,
  }), [facelets, method, stage, basis, down, front, slot]);
  const prepared = useMemo(() => {
    try { return { goal: prepareGoal(input), failure: "" }; }
    catch (cause) { return { goal: null, failure: cause instanceof Error ? cause.message : "Invalid cube." }; }
  }, [input]);
  const current = prepared.goal;
  const complete = !!current?.ready && current.meets(current.state);
  const shown = selected?.playback[position] ?? current?.state;
  const terminal = selected?.playback.at(-1) ?? (complete ? current?.state : undefined);
  const remaining = stage === "zz-f2l" && terminal ? ALL_F2L_SLOTS.find(next => !isF2LSlotSolved(terminal, next)) : undefined;
  const nextStage = remaining ? stage : descriptor.next;
  const title = method === "roux" ? "Roux" : "ZZ";

  useEffect(() => () => worker.current?.terminate(), []);

  function clear() {
    setResult(null); setSelected(null); setPosition(0); setError(""); setHandoff("");
  }

  function start(event: FormEvent) {
    event.preventDefault();
    if (!current?.ready || loading) return;
    clear();
    try {
      const instance = worker.current ?? new Worker(new URL("./substep.worker.ts", import.meta.url), { type: "module" });
      worker.current = instance;
      setLoading(true);
      instance.onmessage = ({ data }: MessageEvent<SubstepMessage>) => {
        if (data.type === "error") setError(data.message);
        else if ("goalScope" in data.result && data.result.goalScope === current.scope) setResult(data.result as GoalResult);
        if (data.type !== "progress") { setLoading(false); setCancelling(false); }
      };
      instance.onerror = () => {
        instance.terminate(); worker.current = null; setLoading(false); setCancelling(false); setError("Could not run the search worker.");
      };
      instance.postMessage({ type: "goal", request: { ...input, depth, strategy, extraTurns: extra,
        executionProfile: execution.profile, experimentalSliceDemand: execution.sliceDemand } satisfies GoalRequest });
    } catch (cause) {
      setLoading(false); setError(cause instanceof Error ? cause.message : "Could not start search.");
    }
  }

  function advance() {
    if (!current || !terminal || !nextStage) return;
    clear();
    setFacelets(absoluteColors(terminal, current.frame.colors));
    setBasis("spatial");
    setStage(nextStage);
    if (remaining) setSlot(remaining);
    setHandoff(`Transferred the verified terminal state. Physical centers ${centerKey(absoluteColors(terminal, current.frame.colors))}.`);
  }

  const rows = useMemo(() => current && result ? result.candidates.map(candidate => ({
    candidate, analysis: candidate.analysis, execution: candidate.execution, executionV2: candidate.executionV2, execution21: candidate.execution21,
    point: comparisonForGoal(candidate, current.frame, result.goalScope, !execution.profile && execution.sliceDemand),
  })) : [], [current, result, execution.profile, execution.sliceDemand]);

  return <main className="app-main solver-shell" id="solver-main" tabIndex={-1}>
    <header className="solver-header"><div><h1>{title} Solver</h1><p>{method === "roux" ? "Left-first blocks, CMLL and last six edges." : "EOCross and two-look last layer."}</p></div><a href="/detect">Scanner ↗</a></header>
    {selector}
    <div className="solver-layout">
      <section className="solver-left">
        <form className="solver-panel input-panel" onSubmit={start}>
          <div className="panel-heading"><h2>State and goal</h2></div>
          <fieldset className="solver-inputs" disabled={loading}>
            <label>Cube facelets<textarea data-testid="state-string-input" spellCheck={false} rows={3} value={facelets}
              onChange={event => { clear(); setFacelets(event.target.value); }} /></label>
            <label>Input coordinates<select value={basis} onChange={event => {
              clear(); setBasis(event.target.value === "spatial" ? "spatial" : "canonical");
            }}>
              <option value="canonical">Standard URFDLB net</option><option value="spatial">Already held in the selected frame</option>
            </select></label>
            <small>The standard net is reoriented using the declared colors. Use the held-frame option for a state recorded in that frame. Scanner transfer supports ordinary fixed-center inputs. Enter movable-center states in their known frame.</small>
            <div className="frame-controls">
              <label>Target D color<select value={down} onChange={event => {
                clear(); const next = event.target.value as CubeFace; setDown(next);
                if (front === next || front === OPPOSITE[next]) setFront(CUBE_FACES.find(face => face !== next && face !== OPPOSITE[next])!);
              }}>{CUBE_FACES.map(face => <option key={face}>{face}</option>)}</select></label>
              <label>Target F color<select value={front} onChange={event => { clear(); setFront(event.target.value as CubeFace); }}>
                {CUBE_FACES.filter(face => face !== down && face !== OPPOSITE[down]).map(face => <option key={face}>{face}</option>)}
              </select></label>
            </div>
            <label>Stage<select value={stage} onChange={event => {
              const choice = stages.find(item => item.id === event.target.value);
              if (choice) { clear(); setStage(choice.id); }
            }}>{stages.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            {stage === "zz-f2l" && <label>Target slot<select value={slot} onChange={event => { clear(); setSlot(event.target.value as F2LSlot); }}>
              {ALL_F2L_SLOTS.map(item => <option key={item}>{item}</option>)}
            </select></label>}
            <small>Prerequisite · {descriptor.prerequisite}</small>
            <small>Goal · {descriptor.description}</small>
            <small>Allowed moves · <code>{descriptor.allowed.join(" ")}</code></small>
            <label>Search strategy<select value={strategy} onChange={event => { clear(); setStrategy(event.target.value === "multi-objective" ? "multi-objective" : "shortest"); }}>
              <option value="shortest">Shortest Search</option><option value="multi-objective">Multi-objective Search</option>
            </select></label>
            <label>Search depth<select value={depth} onChange={event => { clear(); setDepth(event.target.value === "deep" ? "deep" : "standard"); }}>
              <option value="standard">Standard Search · 2.4 s</option><option value="deep">Deep Search · 15 s</option>
            </select></label>
            {strategy === "multi-objective" && <label>Extra-turn allowance<select value={extra ?? DEFAULT_EXTRA_TURNS[depth]}
              onChange={event => { clear(); setExtra(Number(event.target.value)); }}>
              {[0, 1, 2, 3, 4].map(value => <option key={value} value={value}>+{value} turns</option>)}
            </select></label>}
            <MethodExecutionControls options={execution} onChange={clear} />
          </fieldset>
          <p role="status" data-testid="goal-readiness">{prepared.failure || (!current?.ready ? "Prerequisite unmet" : complete ? "Goal already complete" : "Ready · goal incomplete")}</p>
          <div className="search-controls">
            <button className="primary-button" type="submit" disabled={loading || !current?.ready || complete}>Search · {descriptor.label}</button>
            {loading && <button type="button" disabled={cancelling} onClick={() => {
              worker.current?.postMessage({ type: "cancel" }); setCancelling(true);
            }}>{cancelling ? "Cancelling…" : "Cancel search"}</button>}
            {terminal && nextStage && !loading && <button type="button" onClick={advance}>{remaining ? "Continue to next slot" : "Continue to next stage"}</button>}
          </div>
          {loading && !result && <p role="status">Building patterns and searching…</p>}
          {error && <p role="alert" className="error-message">{error}</p>}
          {handoff && <p role="status">{handoff}</p>}
        </form>
        {shown && current && <section className="solver-panel state-panel">
          <h2>Physical cube</h2>
          <p>Target colors in URFDLB order · <code>{CUBE_FACES.map(face => current.frame.colors[face]).join("")}</code></p>
          <p>Physical centers · <code data-testid="physical-centers">{centerKey(absoluteColors(shown, current.frame.colors))}</code></p>
          <CubeNet state={shown} frame={current.frame.colors} />
          <p className="state-code">{absoluteColors(shown, current.frame.colors)}</p>
        </section>}
      </section>
      <section className="solver-right" aria-label="Search results">
        <div className="solver-panel">
          <h2>Proof scope</h2>
          <p>{title} · {descriptor.label} · fixed spatial frame · {descriptor.id === "zz-f2l" ? `${slot} · ` : ""}one turn per allowed token.</p>
          <p>Budget {SEARCH_BUDGET[depth] / 1000} s · maximum {descriptor.depth[depth === "standard" ? 0 : 1]} turns.</p>
          <p data-testid="method-proof">{complete ? "Proven shortest · 0 turns" : result?.provenLength != null
            ? `Proven shortest · ${result.provenLength} ${result.provenLength === 1 ? "turn" : "turns"}` : "Shortest length unproven"}</p>
        </div>
        {result && <SubstepResults result={result} rows={rows} selected={selected?.algorithm ?? null}
          model={execution.model} fixedFrame reclassified={false} onSelect={candidate => { setSelected(candidate); setPosition(0); }}
          onSave={candidate => withLibraryStorage(storage => saveMethodCandidate(storage, input, result, candidate), METHOD_LIBRARY_KEY)} />}
        {selected && current && <section className="solver-panel" aria-label="Playback and execution analysis">
          <h2>Playback and execution analysis</h2>
          <code className="all-moves">{selected.algorithm}</code>
          <p data-testid="current-step">{position === 0 ? "Starting state" : `${position} / ${selected.actionCount} · ${selected.moves[position - 1]}`}</p>
          <PlaybackControls position={position} length={selected.moves.length} seek={setPosition} />
          <MethodExecutionTrace replay={selected} frame={current.frame} profile={execution.profile} />
          <details className="demand-details"><summary>Legacy reference estimates</summary>
            <DemandDetails candidate={selected} analysis={selected.analysis} />
          </details>
        </section>}
      </section>
    </div>
  </main>;
}
