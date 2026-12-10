"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { MethodExecutionControls, executionSettingsLabel, useMethodExecution } from "@/components/experimental-execution/MethodExecution";
import { saveSolverCandidate, withLibraryStorage } from "@/lib/algorithm-library/algorithmLibrary";
import { ALL_F2L_SLOTS, isF2LSlotSolved, type F2LSlot } from "@/lib/cfop-solver/detection";
import { canonicalPlaybackInput, SEARCH_MOVES, selectFrame } from "@/lib/cfop-solver/substep-frame";
import { prepareCfopGoal } from "@/lib/cfop-solver/substep-goal";
import { DEFAULT_EXTRA_TURNS, type SearchStage, type SearchStrategy, type SubstepCandidate, type SubstepMessage,
  type SubstepRequest, type SubstepResult, type SubstepWorkerRequest } from "@/lib/cfop-solver/substep-types";
import { assertPhysicallySolvableCubeFaceletsV1 } from "@/lib/cube/cubeFaceletValidationV1";
import { SOLVED_STATE } from "@/lib/cube/moves";
import { profile21 } from "@/lib/experimental-execution/v2_1/contracts";
import { exampleId, findExample, loadExample } from "@/lib/ui/solverExamples";
import { transferSolverInput, type SolverMethod } from "@/lib/ui/solverInput";
import { loadCFOPPlayback, type WorkbenchGoal, type WorkbenchMode, type WorkbenchResult } from "./cfop-playback";
import { MethodSolver, type FixedDraft } from "./MethodSolver";
import { PlaybackControls } from "./playback-controls";
import { focusCandidatePanel, SelectedCandidate } from "./SelectedCandidate";
import { SolverInputPanel, cfopInputStatus, type InputDraft } from "./SolverInputPanel";
import { AdvancedSearch, FrameControls, SolverExamples, StrategyControl, TransferInput } from "./SolverControls";
import { useRetainedAnalysis, type AnalysisSettings } from "./retained-analysis";
import { SubstepResults } from "./substep-results";
import "./solver.css";

// Compatible with the original Evaluator and scanner transfers.
const DETECTED_SCAN_STORAGE_KEY = "detectedCubeFaceletsV1";
type SolverMode = WorkbenchMode | SearchStage;
const INITIAL_INPUT = { facelets: SOLVED_STATE, basis: "canonical", down: "D", front: "F", entry: "scramble", scramble: "", edited: false } as const satisfies InputDraft;
const INITIAL_FIXED = {
  roux: { ...INITIAL_INPUT, stage: "first-block", slot: "FR", strategy: "shortest", depth: "standard" },
  zz: { ...INITIAL_INPUT, stage: "eo", slot: "FR", strategy: "shortest", depth: "standard" },
} as const satisfies Record<"roux" | "zz", FixedDraft>;

export default function SolverPage() {
  const [method, setMethod] = useState<SolverMethod>("cfop");
  const [draft, setDraft] = useState<InputDraft>(INITIAL_INPUT);
  const [fixed, setFixed] = useState<Record<"roux" | "zz", FixedDraft>>(INITIAL_FIXED);
  const [revision, setRevision] = useState(0);
  const [examples, setExamples] = useState<Partial<Record<SolverMethod, string>>>({});
  const [transferError, setTransferError] = useState("");
  const cfopExecution = useMethodExecution();
  const rouxExecution = useMethodExecution();
  const zzExecution = useMethodExecution();
  const executions = { cfop: cfopExecution, roux: rouxExecution, zz: zzExecution };

  const [mode, setMode] = useState<SolverMode>("complete");
  const [goal, setGoal] = useState<WorkbenchGoal>("cross");
  const [result, setResult] = useState<WorkbenchResult | null>(null);
  const [position, setPosition] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [strategy, setStrategy] = useState<SearchStrategy>("shortest");
  const [extraTurns, setExtraTurns] = useState<number>();
  const [slot, setSlot] = useState<F2LSlot>("FR");
  const [slices, setSlices] = useState(true);
  const [wide, setWide] = useState(false);
  const [rotations, setRotations] = useState(false);
  const [depth, setDepth] = useState<SubstepRequest["depth"]>("standard");
  const [substep, setSubstep] = useState<SubstepResult | null>(null);
  const [selected, setSelected] = useState<SubstepCandidate | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [searched, setSearched] = useState<AnalysisSettings | null>(null);
  const operation = useRef<{ stop: () => void; cancel?: () => void } | null>(null);
  const isSubstep = mode !== "complete" && mode !== "partial";
  const { facelets, down, front } = draft;
  const trimmed = facelets.trim().toUpperCase();
  const settings = { profile: cfopExecution.profile, sliceDemand: cfopExecution.model === "legacy" && cfopExecution.sliceDemand };
  const summary = executionSettingsLabel(settings.profile, settings.sliceDemand);
  const alphabet = (slices ? SEARCH_MOVES : SEARCH_MOVES.slice(0, 18)).join(" ");
  const proofScope = `CFOP ${mode.toUpperCase()}${mode === "f2l" ? ` · ${slot}` : ""} · D=${down} / F=${front} · ${alphabet}`;
  const budget = depth === "deep" ? 15000 : 2400;

  function stop() {
    const current = operation.current;
    operation.current = null;
    current?.stop();
  }

  function reset() {
    stop();
    setLoading(false); setCancelling(false); setResult(null); setSubstep(null); setSelected(null); setPosition(0); setError(""); setSearched(null);
  }

  useEffect(() => () => {
    const current = operation.current;
    operation.current = null;
    current?.stop();
  }, []);

  function applyExample(example: NonNullable<ReturnType<typeof findExample>>, confirmReplacement: boolean) {
    const target = example.method === "cfop" ? draft : fixed[example.method];
    if (confirmReplacement && target.edited && !window.confirm("編集した入力を検証例で置き換えますか？")) return;
    const loaded = loadExample(example);
    reset();
    setTransferError("");
    setMethod(loaded.method);
    setRevision(value => value + 1);
    const execution = executions[loaded.method];
    execution.setModel(loaded.model);
    execution.setSliceDemand(loaded.sliceDemand);
    if (loaded.model === "v2.1") execution.setV21(profile21());
    setExamples(current => ({ ...current, [loaded.method]: exampleId(loaded) }));
    const input: InputDraft = { facelets: loaded.facelets, basis: loaded.basis, down: loaded.down, front: loaded.front,
      scramble: loaded.scramble, entry: "scramble", edited: false };
    if (loaded.method === "cfop") {
      setDraft(input); setMode(loaded.stage); setSlot(loaded.slot); setStrategy(loaded.strategy);
      setDepth(loaded.depth); setExtraTurns(loaded.extra); setSlices(loaded.slices); setWide(false); setRotations(false);
    } else {
      const { method, stage, slot, strategy, depth, extra } = loaded;
      setFixed(current => ({ ...current, [method]: { ...input, stage, slot, strategy, depth, extra } }));
    }
  }

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const example = findExample(query.get("example") ?? "");
    if (example) { applyExample(example, false); return; }
    const linked = query.get("facelets");
    try {
      const transferred = linked ?? sessionStorage.getItem(DETECTED_SCAN_STORAGE_KEY);
      if (!transferred) return;
      if (linked === null) sessionStorage.removeItem(DETECTED_SCAN_STORAGE_KEY);
      assertPhysicallySolvableCubeFaceletsV1(transferred);
      setDraft(current => ({ ...current, facelets: transferred, entry: "facelets", edited: true }));
    } catch {
      setError("転送されたキューブ状態を読み込めませんでした。入力を確認してください。");
    }
    // A route handoff is consumed once. Draft changes never reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function transferFrom(source: SolverMethod) {
    const existing = method === "cfop" ? draft : fixed[method];
    try {
      const input = transferSolverInput(source === "cfop" ? draft : fixed[source], method);
      if (existing.edited && !window.confirm("このメソッドで編集した入力をコピー元の状態で置き換えますか？")) return;
      const updated = { ...input, entry: "facelets", scramble: "", edited: true } as const;
      reset(); setTransferError(""); setExamples(current => ({ ...current, [method]: undefined }));
      if (method === "cfop") setDraft(updated);
      else setFixed(current => ({ ...current, [method]: { ...current[method], ...updated } }));
      setRevision(value => value + 1);
    } catch {
      setTransferError("コピー元が完全で物理的に有効なキューブであることを確認してください。");
    }
  }

  const inputIssue = useMemo(() => cfopInputStatus(trimmed), [trimmed]);
  const goalIssue = useMemo(() => {
    if (inputIssue || mode === "complete" || mode === "partial") return "";
    try { prepareCfopGoal({ facelets: trimmed, down, front, stage: mode, slot, slices }); return ""; }
    catch (cause) { return cause instanceof Error ? cause.message : "開始条件を確認してください。"; }
  }, [inputIssue, mode, trimmed, down, front, slot, slices]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (operation.current !== null || inputIssue || goalIssue) return;
    reset();
    setLoading(true);

    if (mode !== "complete" && mode !== "partial") {
      try {
        const worker = new Worker(new URL("./substep.worker.ts", import.meta.url), { type: "module" });
        const current = {
          stop: () => worker.terminate(),
          cancel: () => worker.postMessage({ type: "cancel" } satisfies SubstepWorkerRequest),
        };
        operation.current = current;
        setSearched(settings);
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
          strategy, extraTurns: extraTurns ?? DEFAULT_EXTRA_TURNS[depth], experimentalSliceDemand: settings.sliceDemand,
          executionProfile: settings.profile,
        } satisfies SubstepRequest);
      } catch (cause) {
        stop(); setLoading(false); setError(cause instanceof Error ? cause.message : "探索に失敗しました。");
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
      if (operation.current === current) { operation.current = null; setLoading(false); }
    }
  }

  const frameColors = substep?.frameColors;
  const frame = useMemo(() => frameColors ? { down, front, colors: frameColors } : null, [frameColors, down, front]);
  const analyzed = useRetainedAnalysis(substep, frame, settings, searched);
  const selectionLost = selected && substep && substep.status !== "searching" && !substep.candidates.some(item => item.algorithm === selected.algorithm);
  const chosen = selectionLost ? null : selected;
  const canContinue = !loading && (mode === "f2l" || mode === "oll") && (chosen || substep?.status === "already-complete");

  function continueCfop() {
    if (!substep || (mode !== "f2l" && mode !== "oll")) return;
    const terminal = chosen?.playback.at(-1) ??
      (substep.status === "already-complete" ? selectFrame(trimmed, down, front).state : null);
    if (!terminal) return;
    const input = canonicalPlaybackInput(terminal, substep.frameColors);
    const normalized = selectFrame(input, down, front).state;
    const remaining = mode === "f2l" && ALL_F2L_SLOTS.find(next => !isF2LSlotSolved(normalized, next));
    reset();
    setDraft(current => ({ ...current, facelets: input, entry: "facelets", edited: true }));
    setExamples(current => ({ ...current, cfop: undefined }));
    if (remaining) setSlot(remaining);
    else setMode(mode === "f2l" ? "oll" : "pll");
  }

  const save = (candidate: SubstepCandidate) => {
    if (!isSubstep || !substep) throw new Error("CFOP の候補を選んでください。");
    return withLibraryStorage(storage => saveSolverCandidate(storage, {
      facelets: trimmed, stage: mode, slot, down, front,
    }, substep.frameColors, candidate));
  };
  const chosenRow = analyzed.rows.find(row => row.candidate.algorithm === chosen?.algorithm);
  const shownCandidate = chosen && chosenRow ? { ...chosen, analysis: chosenRow.analysis } : chosen;
  const currentState = result ? (position === 0 ? result.initialState : result.steps[position - 1]?.stateAfter ?? result.finalState) : trimmed;
  const currentStep = result && position > 0 ? result.steps[position - 1] : null;
  const toolbar = <SolverExamples current={examples[method] ?? ""} onLoad={example => applyExample(example, true)}
    methodSelector={<div className="solver-method"><label>メソッド<select aria-label="Method" value={method} onChange={event => {
      const value = event.target.value;
      if (value === "cfop" || value === "roux" || value === "zz") {
        reset(); setTransferError(""); setMethod(value);
      }
    }}><option value="cfop">CFOP</option><option value="roux">Roux</option><option value="zz">ZZ</option></select></label></div>} />;
  const transfer = <><TransferInput key={method} method={method} onTransfer={transferFrom} disabled={method === "cfop" && loading} />
    {transferError && <p role="alert" className="error-message">{transferError}</p>}</>;
  if (method !== "cfop") return <MethodSolver key={`${method}/${revision}`} method={method} draft={fixed[method]} execution={executions[method]}
    setDraft={change => {
      setFixed(current => ({ ...current, [method]: { ...current[method], ...change } }));
      if (change.facelets !== undefined || change.stage || change.down || change.front) setExamples(current => ({ ...current, [method]: undefined }));
    }} toolbar={toolbar} transfer={transfer} />;

  return <main className="app-main solver-shell" id="solver-main" tabIndex={-1}>
    <header className="solver-header"><div><h1 lang="en">CFOP Solver</h1><p>完全解、部分解、F2L・OLL・PLL の候補を探索します。</p></div></header>
    {toolbar}
    <div className="solver-layout">
      <section className="solver-left" aria-label="入力と探索条件">
        <SolverInputPanel key={revision} method="cfop" draft={draft} disabled={loading} onChange={(change, commit) => {
          if (commit) { reset(); setExamples(current => ({ ...current, cfop: undefined })); }
          setDraft(current => ({ ...current, ...change }));
        }} />
        {transfer}
        <form className="solver-panel input-panel" onSubmit={submit}>
          <div className="panel-heading"><h2>ゴールと探索</h2></div>
          <fieldset className="solver-inputs" disabled={loading}>
            <legend className="sr-only">ゴールと検索の設定</legend>
            <div className="choice-row stage-choices" role="group" aria-label="解法モード">
              {([["complete", "Full Solve · 完全解"], ["partial", "部分解"], ["f2l", "F2L"], ["oll", "OLL"], ["pll", "PLL"]] as const).map(([value, label]) =>
                <label key={value}><input type="radio" name="mode" value={value} checked={mode === value}
                  onChange={() => { reset(); setMode(value); setExamples(current => ({ ...current, cfop: undefined })); }} /> {label}</label>)}
            </div>
            {mode === "partial" && <label>到達目標<select value={goal} onChange={event => { reset(); setGoal(event.target.value as WorkbenchGoal); }}>
              <option value="cross">Cross</option><option value="f2l">F2L</option><option value="oll">OLL</option>
            </select></label>}
            {isSubstep && <>
              <StrategyControl strategy={strategy} onChange={value => { reset(); setStrategy(value); }} />
              <AdvancedSearch depth={depth} extra={extraTurns} strategy={strategy} onDepth={value => { reset(); setDepth(value); }}
                onExtra={value => { reset(); setExtraTurns(value); }}>
                <FrameControls input={draft} onChange={value => {
                  reset(); setDraft(current => ({ ...current, ...value, edited: true })); setExamples(current => ({ ...current, cfop: undefined }));
                }} />
                {mode === "f2l" && <label>対象スロット<select value={slot} onChange={event => { reset(); setSlot(event.target.value as F2LSlot); }}>
                  {ALL_F2L_SLOTS.map(value => <option key={value}>{value}</option>)}
                </select></label>}
                <MethodExecutionControls options={cfopExecution} />
                <label className="slice-option"><input type="checkbox" checked={slices} onChange={event => { reset(); setSlices(event.target.checked); }} /> Include Slice Moves · M/E/S</label>
                <label className="slice-option"><input type="checkbox" checked={wide} onChange={event => { reset(); setWide(event.target.checked); }} /> Include Wide Moves</label>
                <label className="slice-option"><input type="checkbox" checked={rotations} onChange={event => { reset(); setRotations(event.target.checked); }} /> Include Cube Rotations</label>
              </AdvancedSearch>
            </>}
          </fieldset>
          {isSubstep && <div className="solver-settings-summary">
            <p>正規化フレーム · D={down} / F={front}{mode === "f2l" && ` · ${slot}`}</p>
            <p><code>{alphabet}</code></p>
            {(wide || rotations) && <p>再生候補の追加表記 · {wide && "ワイド "}{rotations && "回転"} · 証明は上記の探索手に適用されます。</p>}
            <p>{summary} · {budget / 1000} 秒{strategy === "multi-objective" && ` · 追加 +${extraTurns ?? DEFAULT_EXTRA_TURNS[depth]}`}</p>
          </div>}
          <p role="status" className="input-readiness" data-testid="goal-readiness">{inputIssue || goalIssue || "入力を確認済み"}</p>
          <div className="search-controls">
            <button className="primary-button" type="submit" disabled={loading || Boolean(inputIssue || goalIssue)}>{isSubstep
              ? (analyzed.reclassified ? "Re-search · 現在のモデルで探索" : "Search · 候補を探索") : "Solve · 解法を計算"}</button>
            {loading && isSubstep && <button type="button" disabled={cancelling} onClick={() => {
              operation.current?.cancel?.(); setCancelling(true);
            }}>{cancelling ? "Cancelling…" : "Cancel · 中止"}</button>}
          </div>
          {loading && !substep && <p role="status" data-testid="solver-loading">{isSubstep ? "探索中…" : "計算中…"}</p>}
          {error && <p role="alert" className="error-message">{error}</p>}
        </form>
        <section className="solver-panel state-panel">
          <div className="panel-heading"><h2>{result ? "解法の再生状態" : "入力状態"}</h2><p>{result ? `手順 ${position} / ${result.steps.length}` : "探索に使用するキューブ"}</p></div>
          <CubeNet state={currentState.padEnd(54, "?").slice(0, 54)} /><p className="state-code">{currentState}</p>
        </section>
      </section>
      <section className="solver-right" aria-label="解法結果">
        {!result && !substep && <div className="solver-panel empty-panel"><h2>解法結果</h2><p>{loading ? "探索中…" : "状態と到達目標を指定して計算してください。"}</p></div>}
        {substep && <SubstepResults result={substep} selected={chosen?.algorithm ?? null}
          rows={analyzed.rows} model={cfopExecution.model} reclassified={analyzed.reclassified} pending={analyzed.pending}
          activeProfile={summary} scope={proofScope} budget={budget}
          onSelect={candidate => { setSelected(candidate); setPosition(0); focusCandidatePanel(); }} onSave={save} />}
        {selectionLost && <p role="status">選択していた手順は今回の最終保持候補に含まれていません。</p>}
        {canContinue && !chosen && <button type="button" onClick={continueCfop}>Continue CFOP · 次へ</button>}
        {shownCandidate && frame && <SelectedCandidate candidate={shownCandidate} frame={frame}
          goal={`CFOP ${mode.toUpperCase()}${mode === "f2l" ? ` · ${slot}` : ""}`}
          profile={settings.profile} position={position} seek={setPosition} save={save}
          next={canContinue ? { label: "Continue CFOP · 次へ", action: continueCfop } : undefined} />}
        {result && <div data-testid="solve-result">
          <section className="solver-panel"><div className="panel-heading"><h2>段階</h2><p>{result.alreadyReached ? "目標達成済み · 手順なし"
            : result.mode === "complete" && result.solved ? "完成を検証済み" : `${result.goal.toUpperCase()} に到達 · 部分解はここで終了`}</p></div>
            <div className="phase-list">{result.phases.map(phase => <div className="phase-row" key={phase.phase}><strong>{phase.phase.toUpperCase()}</strong>
              <span>{phase.htm} HTM</span><code>{phase.moves.join(" ") || "手順なし"}</code></div>)}</div>
          </section>
          <section className="solver-panel"><div className="panel-heading"><h2>現在手順</h2><p data-testid="current-step" role="status">
            {position === 0 ? "開始状態" : `${position} / ${result.steps.length} · ${currentStep?.label}`}</p></div>
            <div className="current-moves">{currentStep?.moves.join(" ") || "手順を進めてください"}</div>
            <PlaybackControls position={position} length={result.steps.length} seek={setPosition} />
          </section>
          <section className="solver-panel"><div className="panel-heading"><h2>全体手順</h2><p>{result.moves.length} HTM · {result.goal.toUpperCase()} まで</p></div>
            <code className="all-moves" data-testid="moves-display">{result.moves.join(" ") || "目標達成済み · 手順なし"}</code>
          </section>
        </div>}
      </section>
    </div>
  </main>;
}
