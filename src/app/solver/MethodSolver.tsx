"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { MethodExecutionControls, executionSettingsLabel, type useMethodExecution } from "@/components/experimental-execution/MethodExecution";
import { METHOD_LIBRARY_KEY, saveMethodCandidate } from "@/lib/algorithm-library/methodLibrary";
import { withLibraryStorage } from "@/lib/algorithm-library/algorithmLibrary";
import { ALL_F2L_SLOTS, isF2LSlotSolved, type F2LSlot } from "@/lib/cfop-solver/detection";
import { DEFAULT_EXTRA_TURNS, type SearchStrategy, type SubstepCandidate, type SubstepMessage } from "@/lib/cfop-solver/substep-types";
import { CUBE_FACES } from "@/lib/cube/executionNotation";
import { absoluteColors, centerKey } from "@/lib/goal-search/physical";
import { GOALS, GOAL_VERSION, prepareGoal, type FixedInput, type GoalId, type Method } from "@/lib/goal-search/registry";
import { SEARCH_BUDGET, type GoalRequest, type GoalResult } from "@/lib/goal-search/search";
import { SubstepResults } from "./substep-results";
import { SolverInputPanel, type InputDraft } from "./SolverInputPanel";
import { AdvancedSearch, FrameControls, StrategyControl } from "./SolverControls";
import { focusCandidatePanel, SelectedCandidate } from "./SelectedCandidate";
import { useRetainedAnalysis, type AnalysisSettings } from "./retained-analysis";

const stageCopy: Record<GoalId, { goal: string; entry: string }> = {
  "first-block": { goal: "DL・FL・BL のエッジ、DFL・DBL のコーナー、L センターを揃えます。", entry: "L センターを目標位置に合わせてください。" },
  "second-block": { goal: "左ブロックを維持したまま、右ブロックと R センターを揃えます。", entry: "左ブロックと R センターが揃っている必要があります。" },
  cmll: { goal: "両ブロックを終状態で揃え、U 面のコーナーを正しい位置と向きにします。", entry: "両ブロックを揃えてください。" },
  lse: { goal: "両ブロックを維持し、残りのエッジ・コーナー・センターを揃えます。", entry: "両ブロックを揃え、コーナーを U 回転で整列できる状態にしてください。センターは M スライスの配置が必要です。" },
  eo: { goal: "指定したフレームで 12 個のエッジの向きを揃えます。", entry: "物理的に有効なキューブを入力してください。" },
  eocross: { goal: "全エッジの向きと D クロスの位置を揃えます。", entry: "物理的に有効なキューブを入力してください。" },
  "zz-f2l": { goal: "選択したスロットを揃え、D クロスと揃っているスロットを終状態で保ちます。", entry: "エッジの向きと D クロスを揃えてください。" },
  ocll: { goal: "F2L とエッジの向きを揃えた終状態で、U 面のコーナーの向きも揃えます。", entry: "エッジの向きと F2L を揃えてください。" },
  "zz-pll": { goal: "最後の U 面の位置合わせを含め、すべてのピースとセンターを揃えます。", entry: "F2L と最終層の向きを揃えてください。" },
};

export type FixedDraft = InputDraft & {
  stage: GoalId; slot: F2LSlot; strategy: SearchStrategy; depth: GoalRequest["depth"]; extra?: number;
};

export function MethodSolver({ method, draft, setDraft, execution, toolbar, transfer }: {
  method: Method; draft: FixedDraft; setDraft: (change: Partial<FixedDraft>) => void;
  execution: ReturnType<typeof useMethodExecution>; toolbar: ReactNode; transfer: ReactNode;
}) {
  const { stage, facelets, basis, down, front, slot, depth, strategy, extra } = draft;
  const stages = GOALS.filter(descriptor => descriptor.method === method);
  const [result, setResult] = useState<GoalResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<SubstepCandidate | null>(null);
  const [position, setPosition] = useState(0);
  const [handoff, setHandoff] = useState("");
  const [searched, setSearched] = useState<AnalysisSettings | null>(null);
  const worker = useRef<Worker | null>(null);
  const operation = useRef<symbol | null>(null);
  const descriptor = stages.find(item => item.id === stage)!;
  const copy = stageCopy[stage];
  const input = useMemo<FixedInput>(() => ({
    facelets: facelets.trim().toUpperCase(), goal: { method, id: stage, version: GOAL_VERSION }, basis, down, front,
    slot: stage === "zz-f2l" ? slot : null,
  }), [facelets, method, stage, basis, down, front, slot]);
  const prepared = useMemo(() => {
    if (!input.facelets) return { goal: null, failure: "キューブを入力してください。" };
    if (input.facelets.includes("N")) return { goal: null, failure: "未確認のステッカーをすべて確認してください。" };
    try { return { goal: prepareGoal(input), failure: "" }; }
    catch (cause) { return { goal: null, failure: cause instanceof Error ? cause.message : "キューブを確認してください。" }; }
  }, [input]);
  const current = prepared.goal;
  const prerequisite = current?.blocked && method === "zz" && centerKey(current.state) !== "URFDLB"
    ? "センターが目標位置と一致していません。ZZ の外層手ではセンターを移動できません。キューブの向きと入力基準を確認してください。"
    : copy.entry;
  const complete = !!current?.ready && current.meets(current.state);
  const selectionLost = selected && result && result.status !== "searching" && !result.candidates.some(item => item.algorithm === selected.algorithm);
  const chosen = selectionLost ? null : selected;
  const terminal = chosen?.playback.at(-1) ?? (complete ? current?.state : undefined);
  const remaining = stage === "zz-f2l" && terminal ? ALL_F2L_SLOTS.find(next => !isF2LSlotSolved(terminal, next)) : undefined;
  const nextStage = remaining ? stage : descriptor.next;
  const title = method === "roux" ? "Roux" : "ZZ";
  const settings = { profile: execution.profile, sliceDemand: execution.model === "legacy" && execution.sliceDemand };
  const analyzed = useRetainedAnalysis(result, current?.frame ?? null, settings, searched);
  const summary = executionSettingsLabel(settings.profile, settings.sliceDemand);
  const scope = `${title} ${descriptor.label}${stage === "zz-f2l" ? ` · ${slot}` : ""} · D=${down} / F=${front} · ${descriptor.allowed.join(" ")}`;

  useEffect(() => () => {
    operation.current = null;
    worker.current?.terminate();
    worker.current = null;
  }, []);

  function clear() {
    setResult(null); setSelected(null); setPosition(0); setError(""); setHandoff(""); setSearched(null);
  }
  function update(change: Partial<FixedDraft>, reset = true) {
    if (reset) clear();
    setDraft(change);
  }

  function start(event: FormEvent) {
    event.preventDefault();
    if (!current?.ready || complete || operation.current) return;
    clear();
    try {
      const instance = worker.current ?? new Worker(new URL("./substep.worker.ts", import.meta.url), { type: "module" });
      worker.current = instance;
      const run = Symbol();
      operation.current = run;
      setSearched(settings);
      setLoading(true);
      const finish = () => { operation.current = null; setLoading(false); setCancelling(false); };
      instance.onmessage = ({ data }: MessageEvent<SubstepMessage>) => {
        if (operation.current !== run) return;
        if (data.type === "error") setError(data.message);
        else {
          if (!("goalScope" in data.result) || data.result.goalScope !== current.scope) return;
          setResult(data.result as GoalResult);
        }
        if (data.type !== "progress") finish();
      };
      instance.onerror = () => {
        if (operation.current !== run) return;
        instance.terminate();
        worker.current = null;
        finish();
        setError("探索ワーカーを実行できませんでした。");
      };
      instance.postMessage({ type: "goal", request: { ...input, depth, strategy, extraTurns: extra,
        executionProfile: execution.profile, experimentalSliceDemand: settings.sliceDemand } satisfies GoalRequest });
    } catch (cause) {
      operation.current = null; setLoading(false); setError(cause instanceof Error ? cause.message : "探索を開始できませんでした。");
    }
  }

  function advance() {
    if (!current || !terminal || !nextStage) return;
    const physical = absoluteColors(terminal, current.frame.colors);
    update({ facelets: physical, basis: "spatial", entry: "facelets", stage: nextStage, slot: remaining ?? slot, edited: true });
    setHandoff(`検証済みの終状態を引き継ぎました。物理センター ${centerKey(physical)}。`);
  }
  const next = terminal && nextStage && !loading ? {
    label: remaining ? "Continue to next slot" : "Continue to next stage", action: advance,
  } : undefined;
  const save = (candidate: SubstepCandidate) => {
    if (!result) throw new Error("探索結果を選択してください。");
    return withLibraryStorage(storage => saveMethodCandidate(storage, input, result, candidate), METHOD_LIBRARY_KEY);
  };
  const chosenRow = analyzed.rows.find(row => row.candidate.algorithm === chosen?.algorithm);
  const shownCandidate = chosen && chosenRow ? { ...chosen, analysis: chosenRow.analysis } : chosen;
  return <main className="app-main solver-shell" id="solver-main" tabIndex={-1}>
    <header className="solver-header"><div><h1 lang="en">{title} Solver</h1><p>{method === "roux"
      ? "左ブロックから LSE まで、固定した空間フレームで探索します。" : "EOCross から 2-look Last Layer まで、ゴール別に探索します。"}</p></div></header>
    {toolbar}
    <div className="solver-layout">
      <section className="solver-left" aria-label="入力と探索条件">
        <SolverInputPanel method={method} draft={draft} onChange={(change, commit) => update(change, commit === true)} disabled={loading} />
        <fieldset className="solver-inputs" disabled={loading}>{transfer}</fieldset>
        <form className="solver-panel input-panel" onSubmit={start}>
          <div className="panel-heading"><h2>ゴールと探索</h2></div>
          <fieldset className="solver-inputs" disabled={loading}>
            <legend className="sr-only">ゴールと検索の設定</legend>
            <label>ステージ<select aria-label="Stage" value={stage} onChange={event => {
              const choice = stages.find(item => item.id === event.target.value);
              if (choice) update({ stage: choice.id });
            }}>{stages.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <p className="small-note">{copy.goal}</p>
            <StrategyControl strategy={strategy} onChange={value => update({ strategy: value })} />
            <AdvancedSearch depth={depth} extra={extra} strategy={strategy} onDepth={value => update({ depth: value })} onExtra={value => update({ extra: value })}>
              <FrameControls input={draft} onChange={value => update({ ...value, edited: true })} />
              {stage === "zz-f2l" && <label>対象スロット<select aria-label="Target slot" value={slot} onChange={event => update({ slot: event.target.value as F2LSlot })}>
                {ALL_F2L_SLOTS.map(item => <option key={item}>{item}</option>)}
              </select></label>}
              <MethodExecutionControls options={execution} />
            </AdvancedSearch>
          </fieldset>
          <div className="solver-settings-summary">
            <p>固定空間フレーム · D={down} / F={front}{stage === "zz-f2l" && ` · ${slot}`}</p>
            <p><code>{descriptor.allowed.join(" ")}</code></p>
            <p>{summary} · {SEARCH_BUDGET[depth] / 1000} 秒 · 最大 {descriptor.depth[depth === "standard" ? 0 : 1]} ターン
              {strategy === "multi-objective" && ` · 追加 +${extra ?? DEFAULT_EXTRA_TURNS[depth]}`}</p>
          </div>
          <p role="status" data-testid="goal-readiness" className="input-readiness">
            {prepared.failure || (current?.blocked ? <><span>開始条件を満たしていません。</span>{" "}<span>{prerequisite}</span></>
              : complete ? "ゴール達成済み · 手順なし" : "探索できます · ゴール未達成")}
          </p>
          <div className="search-controls">
            <button className="primary-button" type="submit" disabled={loading || !current?.ready || complete}>
              {analyzed.reclassified ? "Re-search · 現在のモデルで探索" : `Search · ${descriptor.label}`}
            </button>
            {loading && <button type="button" disabled={cancelling} onClick={() => {
              worker.current?.postMessage({ type: "cancel" }); setCancelling(true);
            }}>{cancelling ? "中止しています…" : "Cancel search"}</button>}
            {next && !chosen && <button type="button" onClick={next.action}>{next.label}</button>}
          </div>
          {loading && !result && <p role="status">パターンを準備して探索しています…</p>}
          {error && <p role="alert" className="error-message">{error}</p>}
          {handoff && <p role="status">{handoff}</p>}
        </form>
        {current && <section className="solver-panel state-panel">
          <h2>入力状態</h2>
          <p>目標色 URFDLB · <code>{CUBE_FACES.map(face => current.frame.colors[face]).join("")}</code></p>
          <p>物理センター · <code data-testid="physical-centers">{centerKey(absoluteColors(current.state, current.frame.colors))}</code></p>
          <CubeNet state={current.state} frame={current.frame.colors} />
          <p className="state-code">{absoluteColors(current.state, current.frame.colors)}</p>
        </section>}
      </section>
      <section className="solver-right" aria-label="探索結果">
        <p className="sr-only" data-testid="method-proof">{complete ? "Proven shortest · 0 turns" : result?.provenLength != null
          ? `Proven shortest · ${result.provenLength} ${result.provenLength === 1 ? "turn" : "turns"}` : "Shortest length unproven"}</p>
        {!result && <div className="solver-panel empty-panel"><h2>探索結果</h2><p>{loading ? "探索中…" : complete
          ? "このゴールは達成済みです。次の段階に進めます。" : "入力とゴールを確認し、探索を開始してください。"}</p></div>}
        {result && <SubstepResults result={result} rows={analyzed.rows} selected={chosen?.algorithm ?? null}
          model={execution.model} fixedFrame reclassified={analyzed.reclassified} pending={analyzed.pending}
          activeProfile={summary} scope={scope} budget={result.budgetMs}
          onSelect={candidate => { setSelected(candidate); setPosition(0); focusCandidatePanel(); }} onSave={save} />}
        {selectionLost && <p role="status">選択していた手順は今回の最終保持候補に含まれていません。</p>}
        {shownCandidate && current && <SelectedCandidate candidate={shownCandidate} frame={current.frame} goal={descriptor.label}
          profile={settings.profile} position={position} seek={setPosition} save={save} next={next} fixedFrame />}
      </section>
    </div>
  </main>;
}
