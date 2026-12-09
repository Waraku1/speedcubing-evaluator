"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { assertPhysicallySolvableCubeFaceletsV1 } from "@/lib/cube/cubeFaceletValidationV1";
import { loadCFOPPlayback, type WorkbenchGoal, type WorkbenchMode, type WorkbenchResult } from "./cfop-playback";
import { DemandDetails, SubstepResults } from "./substep-results";
import { CUBE_FACES, DEFAULT_EXTRA_TURNS, OPPOSITE, type CubeFace, type SearchStage, type SearchStrategy, type SubstepCandidate, type SubstepMessage, type SubstepRequest, type SubstepResult, type SubstepWorkerRequest } from "@/lib/cfop-solver/substep-types";
import { ALL_F2L_SLOTS, isF2LSlotSolved, type F2LSlot } from "@/lib/cfop-solver/detection";
import { canonicalPlaybackInput, selectFrame } from "@/lib/cfop-solver/substep-frame";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "@/lib/cfop-solver/substep-reference-model";
import { executionComparisonPoint, executionComparisonPointV2, executionComparisonPoint21, executionProfileIdentity, legacyComparisonIdentity, legacyComparisonPoint, scopeComparison } from "@/lib/cfop-solver/substep-comparison";
import { executionProfileV1 } from "@/lib/experimental-execution/contracts";
import { profile21 } from "@/lib/experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "@/lib/experimental-execution/v2_1/simulate";
import { ExecutionProfile21Controls, ExecutionTrace21Panel } from "@/components/experimental-execution/ExecutionModel21Panel";
import { profileV2 } from "@/lib/experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "@/lib/experimental-execution/v2/simulate";
import { ExecutionProfileV2Controls, ExecutionTraceV2Panel } from "@/components/experimental-execution/ExecutionModelV2Panel";
import { analyzeExecutionV1 } from "@/lib/experimental-execution/simulate";
import { ExecutionProfileControls, ExecutionTracePanel } from "@/components/experimental-execution/ExecutionModelPanel";
import { CubeNet } from "@/components/cube/CubeNet";
import { saveSolverCandidate, withLibraryStorage } from "@/lib/algorithm-library/algorithmLibrary";
import { MethodSolver } from "./MethodSolver";
import { PlaybackControls } from "./playback-controls";
import "./solver.css";

const SOLVED = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";
// Retain compatibility with earlier scanner builds that stored a solver input.
const DETECTED_SCAN_STORAGE_KEY = "detectedCubeFaceletsV1";
type SolverMode = WorkbenchMode | SearchStage;
export default function SolverPage() {
  const [method, setMethod] = useState<"cfop" | "roux" | "zz">("cfop");
  const [facelets, setFacelets] = useState(SOLVED);
  const [mode, setMode] = useState<SolverMode>("complete");
  const [goal, setGoal] = useState<WorkbenchGoal>("cross");
  const [result, setResult] = useState<WorkbenchResult | null>(null);
  const [position, setPosition] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [strategy, setStrategy] = useState<SearchStrategy>("shortest");
  const [extraTurns, setExtraTurns] = useState<number | null>(null);
  const [slot, setSlot] = useState<F2LSlot>("FR");
  const [slices, setSlices] = useState(true);
  const [wide, setWide] = useState(false);
  const [rotations, setRotations] = useState(false);
  const [depth, setDepth] = useState<SubstepRequest["depth"]>("standard");
  const [down, setDown] = useState<CubeFace>("D");
  const [front, setFront] = useState<CubeFace>("F");
  const [substep, setSubstep] = useState<SubstepResult | null>(null);
  const [selected, setSelected] = useState<SubstepCandidate | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [experimentalSliceDemand, setExperimentalSliceDemand] = useState(false);
  const [model, setModel] = useState<"legacy" | "stateful" | "v2" | "v2.1">("legacy");
  const [profileV21, setProfileV21] = useState(() => profile21());
  const [v2Profile, setV2Profile] = useState(() => profileV2());
  const [executionProfile, setExecutionProfile] = useState(() => executionProfileV1());
  const operation = useRef<{ stop: () => void; cancel?: () => void } | null>(null);
  const isSubstep = mode !== "complete" && mode !== "partial";

  function stop() {
    const current = operation.current;
    operation.current = null;
    current?.stop();
  }

  function reset() {
    stop();
    setLoading(false);
    setCancelling(false);
    setResult(null);
    setSubstep(null);
    setSelected(null);
    setPosition(0);
    setError("");
  }

  useEffect(() => () => {
    const current = operation.current;
    operation.current = null;
    current?.stop();
  }, []);

  useEffect(() => {
    const linked = new URLSearchParams(window.location.search).get("facelets");
    const transferred = linked ?? sessionStorage.getItem(DETECTED_SCAN_STORAGE_KEY);
    if (!transferred) return;
    if (linked === null) sessionStorage.removeItem(DETECTED_SCAN_STORAGE_KEY);
    try {
      assertPhysicallySolvableCubeFaceletsV1(transferred);
      setFacelets(transferred);
      setResult(null);
      setPosition(0);
    } catch {
      setError("転送されたキューブ状態を読み込めませんでした。入力を確認してください。");
    }
  }, []);

  const activeExecutionProfile = model === "v2.1" ? profileV21 : model === "v2" ? v2Profile :
    model === "stateful" ? executionProfile : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (operation.current !== null) return;
    reset();
    setLoading(true);
    const trimmed = facelets.trim().toUpperCase();

    if (mode !== "complete" && mode !== "partial") {
      try {
        assertPhysicallySolvableCubeFaceletsV1(trimmed);
        const worker = new Worker(new URL("./substep.worker.ts", import.meta.url), { type: "module" });
        const current = {
          stop: () => worker.terminate(),
          cancel: () => worker.postMessage({ type: "cancel" } satisfies SubstepWorkerRequest),
        };
        operation.current = current;
        const finish = () => { stop(); setLoading(false); setCancelling(false); };
        worker.onmessage = ({ data }: MessageEvent<SubstepMessage>) => {
          if (operation.current !== current) return;
          if (data.type === "error") setError(data.message);
          else setSubstep(data.result);
          if (data.type !== "progress") finish();
        };
        worker.onerror = () => {
          if (operation.current !== current) return;
          setError("探索を開始できませんでした。ページを再読み込みしてください。");
          finish();
        };
        worker.postMessage({
          facelets: trimmed, stage: mode, slot, slices, wide, rotations, depth, down, front,
          strategy, extraTurns: extraTurns ?? DEFAULT_EXTRA_TURNS[depth], experimentalSliceDemand,
          executionProfile: activeExecutionProfile,
        } satisfies SubstepRequest);
      } catch (cause) {
        stop();
        setLoading(false);
        setError(cause instanceof Error ? cause.message : "探索に失敗しました。");
      }
      return;
    }

    const controller = new AbortController();
    const current = { stop: () => controller.abort() };
    operation.current = current;
    try {
      assertPhysicallySolvableCubeFaceletsV1(trimmed);
      const solved = await loadCFOPPlayback(trimmed, mode, goal, controller.signal);
      if (operation.current === current) setResult(solved);
    } catch (cause) {
      if (operation.current === current) setError(cause instanceof Error ? cause.message : "通信に失敗しました。");
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setLoading(false);
      }
    }
  }

  const searchComparison = substep?.comparison;
  const searchExecutionId = searchComparison?.executionProfile ? executionProfileIdentity(searchComparison.executionProfile) : null;
  const displayExecutionId = activeExecutionProfile ? executionProfileIdentity(activeExecutionProfile) : null;
  const searchSliceDemand = searchComparison?.experimentalSliceDemand ?? false;
  const reclassified = searchComparison !== undefined && (searchExecutionId !== displayExecutionId ||
    (model === "legacy" && searchSliceDemand !== experimentalSliceDemand));
  const colors = substep?.frameColors;
  const frame = useMemo(() => colors ? { down, front, colors } : null, [colors, down, front]);
  const rows = useMemo(() => {
    if (!frame || !substep) return [];
    const identity = legacyComparisonIdentity(frame, experimentalSliceDemand);
    const sliceProfile = experimentalSliceDemand ? EXPERIMENTAL_SLICE_PROFILE_V1 : undefined;
    const scoped = (point: ReturnType<typeof legacyComparisonPoint>) => scopeComparison(point, substep.goalScope);
    return substep.candidates.map(candidate => {
      if (model === "v2.1") {
        const execution21 = candidate.execution21 && displayExecutionId === searchExecutionId
          ? candidate.execution21 : analyzeExecution21(candidate, frame, profileV21);
        return { candidate, analysis: candidate.analysis, execution21, point: scoped(executionComparisonPoint21(candidate.turnCount, execution21)) };
      }
      if (model === "v2") {
        const executionV2 = candidate.executionV2 && displayExecutionId === searchExecutionId
          ? candidate.executionV2 : analyzeExecutionV2(candidate, frame, v2Profile);
        return { candidate, analysis: candidate.analysis, executionV2, point: scoped(executionComparisonPointV2(candidate.turnCount, executionV2)) };
      }
      if (model === "stateful") {
        const execution = candidate.execution && displayExecutionId === searchExecutionId
          ? candidate.execution : analyzeExecutionV1(candidate, frame, executionProfile);
        return { candidate, analysis: candidate.analysis, execution, point: scoped(executionComparisonPoint(candidate.turnCount, execution)) };
      }
      const analysis = searchSliceDemand === experimentalSliceDemand
        ? candidate.analysis : analyzeSubstep(candidate.moves, sliceProfile);
      return { candidate, analysis, point: scoped(legacyComparisonPoint(candidate.turnCount, analysis, identity)) };
    });
  }, [frame, substep, experimentalSliceDemand, model, displayExecutionId, searchExecutionId, executionProfile, v2Profile, profileV21, searchSliceDemand]);

  const selectedAnalysis = useMemo(() => selected ? analyzeSubstep(selected.moves,
    experimentalSliceDemand ? EXPERIMENTAL_SLICE_PROFILE_V1 : undefined) : null, [experimentalSliceDemand, selected]);
  const selectedExecution = useMemo(() => model === "stateful" && selected && frame
    ? analyzeExecutionV1(selected, frame, executionProfile, true) : null, [model, selected, frame, executionProfile]);
  const selectedV2 = useMemo(() => model === "v2" && selected && frame
    ? analyzeExecutionV2(selected, frame, v2Profile, true) : null, [model, selected, frame, v2Profile]);

  const selected21 = useMemo(() => model === "v2.1" && selected && frame
    ? analyzeExecution21(selected, frame, profileV21, true) : null, [model, selected, frame, profileV21]);

  function continueCfop() {
    if (!substep || !isSubstep || (mode !== "f2l" && mode !== "oll")) return;
    const terminal = selected?.playback.at(-1) ??
      (substep.status === "already-complete" ? selectFrame(facelets.trim().toUpperCase(), down, front).state : null);
    if (!terminal) return;
    const input = canonicalPlaybackInput(terminal, substep.frameColors);
    const normalized = selectFrame(input, down, front).state;
    const remaining = mode === "f2l" && ALL_F2L_SLOTS.find(next => !isF2LSlotSolved(normalized, next));
    reset();
    setFacelets(input);
    if (remaining) setSlot(remaining);
    else setMode(mode === "f2l" ? "oll" : "pll");
  }

  const currentState = selected?.playback[position] ??
    (result ? (position === 0 ? result.initialState : result.steps[position - 1]?.stateAfter ?? result.finalState) : facelets.trim().toUpperCase());
  const currentStep = result && position > 0 ? result.steps[position - 1] : null;
  const selector = <div className="solver-method" lang="en">
    <label>Method<select value={method} onChange={event => {
      reset();
      const value = event.target.value;
      if (value === "cfop" || value === "roux" || value === "zz") setMethod(value);
    }}><option value="cfop">CFOP</option><option value="roux">Roux</option><option value="zz">ZZ</option></select></label>
  </div>;
  if (method !== "cfop") return <MethodSolver key={method} method={method} initialFacelets={facelets} selector={selector} />;
  return <main className="app-main solver-shell" id="solver-main" tabIndex={-1} lang="ja">
    <header className="solver-header"><div><h1>CFOP Solver</h1><p>キューブ状態から、段階ごとの解法と候補手順を確認します。</p></div><a href="/detect">カメラ検出へ ↗</a></header>
    {selector}
    <div className="solver-layout">
      <section className="solver-left" aria-label="入力と状態">
        <form className="solver-panel input-panel" onSubmit={submit}>
          <div className="panel-heading"><div><h2>入力と到達目標</h2><p>URFDLB順、各面9文字の54面入力</p></div></div>
          <fieldset className="solver-inputs" disabled={loading}>
          <label htmlFor="facelets">キューブ状態</label>
          <textarea id="facelets" data-testid="state-string-input" spellCheck={false} value={facelets} onChange={(event) => { reset(); setFacelets(event.target.value); }} rows={3} aria-describedby="facelet-help" />
          <small id="facelet-help">U / R / F / D / L / B を各9個。中央色は固定です。</small>
          <div className="choice-row" role="group" aria-label="解法モード">
            {([["complete", "Full Solve · 完全解"], ["partial", "部分解"], ["f2l", "F2L"], ["oll", "OLL"], ["pll", "PLL"]] as const).map(([value, label]) =>
              <label key={value}><input type="radio" name="mode" value={value} checked={mode === value}
                onChange={() => { reset(); setMode(value); }} /> {label}</label>)}
          </div>
          {mode === "partial" && <label htmlFor="goal">到達目標<select id="goal" disabled={loading} value={goal} onChange={(event) => { reset(); setGoal(event.target.value as WorkbenchGoal); }}><option value="cross">Cross</option><option value="f2l">F2L</option><option value="oll">OLL</option></select></label>}
          {isSubstep && <>
            <div className="frame-controls">
              <label>D 面の色<select value={down} onChange={event => {
                reset();
                const next = event.target.value as CubeFace;
                setDown(next);
                if (front === next || front === OPPOSITE[next]) setFront(CUBE_FACES.find(face => face !== next && face !== OPPOSITE[next])!);
              }}>{CUBE_FACES.map(face => <option key={face}>{face}</option>)}</select></label>
              <label>F 面の色<select value={front} onChange={event => { reset(); setFront(event.target.value as CubeFace); }}>
                {CUBE_FACES.filter(face => face !== down && face !== OPPOSITE[down]).map(face => <option key={face}>{face}</option>)}
              </select></label>
            </div>
            {mode === "f2l" && <label>対象スロット<select value={slot} onChange={event => { reset(); setSlot(event.target.value as F2LSlot); }}>
              {ALL_F2L_SLOTS.map(value => <option key={value}>{value}</option>)}
            </select></label>}
            <label>Search strategy<select value={strategy} onChange={event => { reset(); setStrategy(event.target.value as SearchStrategy); }}>
              <option value="shortest">Shortest Search</option><option value="multi-objective">Multi-objective Search</option>
            </select></label>
            <label>探索の深さ<select value={depth} onChange={event => { reset(); setDepth(event.target.value as SubstepRequest["depth"]); }}>
              <option value="standard">Standard Search</option><option value="deep">Deep Search</option>
            </select></label>
            {strategy === "multi-objective" && <label>Extra-turn allowance<select value={extraTurns ?? DEFAULT_EXTRA_TURNS[depth]}
              onChange={event => { reset(); setExtraTurns(Number(event.target.value)); }}>
              {[0, 1, 2, 3, 4].map(value => <option key={value} value={value}>+{value} turns</option>)}
            </select></label>}
            <label>Comparison model<select value={model} onChange={event => {
              const value = event.target.value;
              if (value === "legacy" || value === "stateful" || value === "v2" || value === "v2.1") setModel(value);
            }}>
              <option value="legacy">Legacy Reference Model</option>
              <option value="stateful">Stateful Execution Model v1 (Experimental)</option>
              <option value="v2">Evidence-grounded Execution Model v2</option>
              <option value="v2.1">Evidence-grounded Execution Model v2.1</option>
            </select></label>
            {model === "v2.1" ? <ExecutionProfile21Controls profile={profileV21} onChange={setProfileV21} />
              : model === "v2" ? <ExecutionProfileV2Controls profile={v2Profile} onChange={setV2Profile} />
              : model === "stateful" ? <ExecutionProfileControls profile={executionProfile} onChange={setExecutionProfile} /> : <>
            <label className="slice-option"><input type="checkbox" checked={experimentalSliceDemand}
              aria-describedby="slice-demand-help" onChange={event => setExperimentalSliceDemand(event.target.checked)} /> Experimental Slice Demand</label>
            <small id="slice-demand-help">{experimentalSliceDemand
              ? "Reference model: outer turns + uncalibrated slice-demand-v1. Wide turns and rotations remain unsupported."
              : "Reference model: outer turns. A sequence with slice, wide, or rotation actions has no complete estimate."}</small>
            </>}
            <label className="slice-option"><input type="checkbox" checked={slices} onChange={event => { reset(); setSlices(event.target.checked); }} /> Include Slice Moves · M/E/S を含める</label>
            <label className="slice-option"><input type="checkbox" checked={wide} onChange={event => { reset(); setWide(event.target.checked); }} /> Include Wide Moves</label>
            <label className="slice-option"><input type="checkbox" checked={rotations} onChange={event => { reset(); setRotations(event.target.checked); }} /> Include Cube Rotations</label>
            <small>90°・180°ともに 1 動作。ターン数は外層・中央層・ワイドターンの合計です。</small>
          </>}
          </fieldset>
          <div className="search-controls">
            <button className="primary-button" type="submit" disabled={loading}>{isSubstep ? (reclassified ? "Re-search · 現在のモデルで探索" : "Search · 候補を探索") : "Solve · 解法を計算"}</button>
            {loading && isSubstep && <button type="button" disabled={cancelling} onClick={() => {
              operation.current?.cancel?.();
              setCancelling(true);
            }}>{cancelling ? "Cancelling…" : "Cancel · 中止"}</button>}
          </div>
          {loading && !substep && <p role="status" data-testid="solver-loading">{isSubstep ? "探索中…" : "計算中…"}</p>}
          {error && <p role="alert" className="error-message">{error}</p>}
        </form>
        <section className="solver-panel state-panel"><div className="panel-heading"><div><h2>キューブ状態</h2><p>{selected ? `手順 ${position} / ${selected.moves.length}` : result ? `手順 ${position} / ${result.steps.length}` : "入力プレビュー"}</p></div></div><CubeNet state={currentState.padEnd(54, "?").slice(0, 54)} frame={selected ? substep?.frameColors : undefined} /><p className="state-code">{currentState}</p></section>
      </section>
      <section className="solver-right" aria-label="解法結果">
        {!result && !substep && !loading && <div className="solver-panel empty-panel"><h2>解法結果</h2><p>状態と到達目標を指定して計算してください。</p></div>}
        {substep && <SubstepResults result={substep} selected={selected?.algorithm ?? null}
          rows={rows} model={model} reclassified={reclassified}
          onSelect={candidate => { setSelected(candidate); setPosition(0); }}
          onSave={async candidate => {
            if (!isSubstep) throw new Error("Select a CFOP substep first.");
            return withLibraryStorage(storage => saveSolverCandidate(storage, {
              facelets: facelets.trim().toUpperCase(), stage: mode, slot, down, front,
            }, substep.frameColors, candidate));
          }} />}
        {!loading && (mode === "f2l" || mode === "oll") && (selected || substep?.status === "already-complete") &&
          <div className="search-controls"><button type="button" onClick={continueCfop}>Continue CFOP · 次へ</button></div>}
        {selected && selectedAnalysis && <section className="solver-panel" aria-label="候補の再生と参考推定">
          <div className="panel-heading"><div><h2>候補の再生と参考推定</h2>
            <p data-testid="current-step">{position === 0 ? "開始状態" : `${position} / ${selected.moves.length} · ${selected.moves[position - 1]}`}</p>
          </div></div>
          <code className="all-moves">{selected.algorithm}</code>
          <PlaybackControls position={position} length={selected.moves.length} seek={setPosition} />
          {selectedExecution && <ExecutionTracePanel result={selectedExecution} />}
          {selectedV2 && <ExecutionTraceV2Panel result={selectedV2} />}
          {selected21 && <ExecutionTrace21Panel result={selected21} />}
          <details className="demand-details"><summary>モデル参考推定の詳細</summary><DemandDetails candidate={selected} analysis={selectedAnalysis} /></details>
        </section>}
        {result && <div data-testid="solve-result">
          <section className="solver-panel"><div className="panel-heading"><div><h2>段階</h2><p>{result.alreadyReached ? "目標達成済み · 手順なし" : result.mode === "complete" && result.solved ? "完成を検証済み" : `${result.goal.toUpperCase()} に到達 · 部分解はここで終了`}</p></div></div>
            <div className="phase-list">{result.phases.map((phase) => <div className="phase-row" key={phase.phase}><strong>{phase.phase.toUpperCase()}</strong><span>{phase.htm} HTM</span><code>{phase.moves.join(" ") || "手順なし"}</code></div>)}</div>
          </section>
          <section className="solver-panel"><div className="panel-heading"><div><h2>現在手順</h2><p data-testid="current-step">{position === 0 ? "開始状態" : `${position} / ${result.steps.length} · ${currentStep?.label}`}</p></div></div>
            <div className="current-moves">{currentStep?.moves.join(" ") || "手順を進めてください"}</div>
            <PlaybackControls position={position} length={result.steps.length} seek={setPosition} />
            <p className="small-note">{currentStep ? `${currentStep.phase.toUpperCase()} · ${currentStep.htm} HTM` : "各ステップ後の状態を表示します"}</p>
          </section>
          <section className="solver-panel"><div className="panel-heading"><div><h2>全体手順</h2><p>{result.moves.length} HTM · {result.goal.toUpperCase()}まで</p></div></div><code className="all-moves" data-testid="moves-display">{result.moves.join(" ") || "目標達成済み · 手順なし"}</code></section>

        </div>}
      </section>
    </div>
  </main>;
}
