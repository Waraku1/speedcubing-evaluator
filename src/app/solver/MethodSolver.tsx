"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { MethodExecutionControls, executionSettingsLabel, type useMethodExecution } from "@/components/experimental-execution/MethodExecution";
import { saveMethodCandidate } from "@/lib/algorithm-library/methodLibrary";
import { saveIndexedAlgorithm } from "@/lib/local-library/storage";
import { ALL_F2L_SLOTS, isF2LSlotSolved, type F2LSlot } from "@/lib/cfop-solver/detection";
import { DEFAULT_EXTRA_TURNS, type SearchStrategy, type SubstepCandidate } from "@/lib/cfop-solver/substep-types";
import { CUBE_FACES } from "@/lib/cube/executionNotation";
import { absoluteColors, centerKey } from "@/lib/goal-search/physical";
import { GOALS, GOAL_VERSION, prepareGoal, type FixedInput, type GoalId, type Method } from "@/lib/goal-search/registry";
import { goalWorkerClient } from "./goalWorkerClient";
import { useSearchBudget } from "./useSearchBudget";
import { productBudgetMilliseconds } from "@/lib/cfop-solver/timeBudget";
import { recordSearch } from "@/lib/local-library/storage";
import { type GoalRequest, type GoalResult } from "@/lib/goal-search/search";
import { SubstepResults } from "./substep-results";
import { SolverInputPanel, type InputDraft } from "./SolverInputPanel";
import { AdvancedSearch, FrameControls, SearchBudgetControl, StrategyControl } from "./SolverControls";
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

const stageEnglish: Record<GoalId, {goal:string; entry:string}> = {
  "first-block": {goal:"Solve the DL, FL and BL edges, the DFL and DBL corners, and the L center.",entry:"Align the L center with its target."},
  "second-block": {goal:"Preserve the left block while solving the right block and R center.",entry:"The left block and R center must be in place."},
  cmll: {goal:"Finish with both blocks solved and the U corners placed and oriented.",entry:"Solve both blocks first."},
  lse: {goal:"Preserve both blocks while solving the remaining edges, corners and centers.",entry:"Both blocks must be solved. Corners must align by a U turn and the centers must have an M-slice alignment."},
  eo: {goal:"Orient all 12 edges in the selected frame.",entry:"Enter a physically valid cube."},
  eocross: {goal:"Orient all edges and solve the D cross.",entry:"Enter a physically valid cube."},
  "zz-f2l": {goal:"Solve the selected slot while retaining the D cross and completed slots.",entry:"Orient the edges and solve the D cross first."},
  ocll: {goal:"Preserve F2L and edge orientation while orienting the U corners.",entry:"Orient the edges and complete F2L first."},
  "zz-pll": {goal:"Solve all pieces and centers, including the final U adjustment.",entry:"Complete F2L and orient the last layer first."},
};


export type FixedDraft = InputDraft & {
  stage: GoalId; slot: F2LSlot; strategy: SearchStrategy; depth: GoalRequest["depth"]; extra?: number;
};

export function MethodSolver({ method, draft, setDraft, execution, toolbar, transfer }: {
  method: Method; draft: FixedDraft; setDraft: (change: Partial<FixedDraft>) => void;
  execution: ReturnType<typeof useMethodExecution>; toolbar: ReactNode; transfer: ReactNode;
}) {
  const { t: localize, language } = useLocale();
  const [searchBudget, setSearchBudget] = useSearchBudget();
  const budget = productBudgetMilliseconds(searchBudget);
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
  const localSearch = useMemo(() => goalWorkerClient(), []);
  const operation = useRef<ReturnType<typeof localSearch.start> | null>(null);
  const descriptor = stages.find(item => item.id === stage)!;
  const copy = (language === "en" ? stageEnglish : stageCopy)[stage];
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
  const chosen = selected;
  const terminal = chosen?.playback.at(-1) ?? (complete ? current?.state : undefined);
  const remaining = stage === "zz-f2l" && terminal ? ALL_F2L_SLOTS.find(next => !isF2LSlotSolved(terminal, next)) : undefined;
  const nextStage = remaining ? stage : descriptor.next;
  const title = method === "roux" ? "Roux" : "ZZ";
  const settings = { profile: execution.profile, sliceDemand: execution.model === "legacy" && execution.sliceDemand };
  const analyzed = useRetainedAnalysis(result, current?.frame ?? null, settings, searched);
  const summary = executionSettingsLabel(settings.profile, settings.sliceDemand);
  const scope = `${title} ${descriptor.label}${stage === "zz-f2l" ? ` · ${slot}` : ""} · D=${down} / F=${front} · ${descriptor.allowed.join(" ")}`;

  useEffect(() => () => {
    operation.current?.stop();
    operation.current = null;
    localSearch.dispose();
  }, [localSearch]);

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
      const finish = () => { operation.current = null; setLoading(false); setCancelling(false); };
      const request: GoalRequest = { ...input, depth, strategy, extraTurns: extra,
        timeBudgetMs: budget, executionProfile: execution.profile, experimentalSliceDemand: settings.sliceDemand };
      const active = localSearch.start({ type: "goal", request }, data => {
        if (operation.current !== active) return;
        if (data.type === "error") setError(data.message);
        else {
          if (data.result.goalScope !== current.scope || !("budgetMs" in data.result)) return;
          setResult(data.result as GoalResult);
          if (data.type === "complete") void recordSearch({method, stage, status:data.result.status,
            elapsedMs:data.result.elapsedMs, verifiedCount:data.result.candidates.length, provenLength:data.result.provenLength ?? undefined}).catch(() => {});
        }
        if (data.type !== "progress") finish();
      }, finish);
      operation.current = active;
      setSearched(settings);
      setLoading(true);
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
    return saveIndexedAlgorithm(true, JSON.stringify(searched?.profile ?? { model: "legacy", sliceDemand: searched?.sliceDemand }), storage => saveMethodCandidate(storage, input, result, candidate));
  };
  const chosenRow = analyzed.rows.find(row => row.candidate.algorithm === chosen?.algorithm);
  const shownCandidate = chosen && chosenRow ? { ...chosen, analysis: chosenRow.analysis } : chosen;
  return <main className="app-main solver-shell" id="solver-main" tabIndex={-1}>
    <header className="solver-header"><div><h1 lang="en">Solver</h1><p>{method === "roux"
      ? <Text id="ui.rouxIntro" /> : <Text id="ui.zzIntro" />}</p></div></header>
    {toolbar}
    <div className="solver-layout">
      <section className="solver-left" aria-label={localize("ui.inputAndSearch")}>
        <SolverInputPanel method={method} draft={draft} onChange={(change, commit) => update(change, commit === true)} disabled={loading} />
        <fieldset className="solver-inputs" disabled={loading}>{transfer}</fieldset>
        <form className="solver-panel input-panel" onSubmit={start}>
          <div className="panel-heading"><h2><Text id="ui.goalAndSearch" /></h2></div>
          <fieldset className="solver-inputs" disabled={loading}>
            <legend className="sr-only"><Text id="ui.goalSettings" /></legend>
            <label><Text id="ui.stage" /><select aria-label={localize("ui.stageAria")} value={stage} onChange={event => {
              const choice = stages.find(item => item.id === event.target.value);
              if (choice) update({ stage: choice.id });
            }}>{stages.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label>
            <p className="small-note">{copy.goal}</p>
            <SearchBudgetControl budget={searchBudget} update={setSearchBudget} />
            <StrategyControl strategy={strategy} onChange={value => update({ strategy: value })} />
            <AdvancedSearch depth={depth} extra={extra} strategy={strategy} onDepth={value => update({ depth: value })} onExtra={value => update({ extra: value })}>
              <FrameControls input={draft} onChange={value => update({ ...value, edited: true })} />
              {stage === "zz-f2l" && <label><Text id="ui.targetSlot" /><select aria-label={localize("ui.targetSlotAria")} value={slot} onChange={event => update({ slot: event.target.value as F2LSlot })}>
                {ALL_F2L_SLOTS.map(item => <option key={item}>{item}</option>)}
              </select></label>}
              <MethodExecutionControls options={execution} />
            </AdvancedSearch>
          </fieldset>
          <div className="solver-settings-summary">
            <p><Text id="ui.fixedFrame" />{down} / F={front}{stage === "zz-f2l" && ` · ${slot}`}</p>
            <p><code>{descriptor.allowed.join(" ")}</code></p>
            <p>{summary} · {budget / 1000}{" "}<Text id="ui.secondsUpTo" />{" "}{descriptor.depth[depth === "standard" ? 0 : 1]}{" "}<Text id="ui.turns" />{strategy === "multi-objective" && ` · 追加 +${extra ?? DEFAULT_EXTRA_TURNS[depth]}`}</p>
          </div>
          <p role="status" data-testid="goal-readiness" className="input-readiness">
            {prepared.failure || (current?.blocked ? <><span><Text id="ui.notReady" /></span>{" "}<span>{prerequisite}</span></>
              : complete ? <Text id="ui.goalReached" /> : <Text id="ui.ready" />)}
          </p>
          <div className="search-controls">
            <button className="primary-button" type="submit" disabled={loading || !current?.ready || complete}>
              {analyzed.reclassified ? <Text id="ui.rerun" /> : `Search · ${descriptor.label}`}
            </button>
            {loading && <button type="button" disabled={cancelling} onClick={() => {
              operation.current?.cancel(); setCancelling(true);
            }}>{cancelling ? <Text id="ui.cancellingJa" /> : <Text id="ui.cancelSearch" />}</button>}
            {next && !chosen && <button type="button" onClick={next.action}>{next.label}</button>}
          </div>
          {loading && !result && <p role="status"><Text id="ui.waitPatterns" /></p>}
          {error && <p role="alert" className="error-message">{error}</p>}
          {handoff && <p role="status">{handoff}</p>}
        </form>
        {current && <section className="solver-panel state-panel">
          <h2><Text id="ui.inputState" /></h2>
          <p><Text id="ui.targetColors" />{" "}<code>{CUBE_FACES.map(face => current.frame.colors[face]).join("")}</code></p>
          <p><Text id="ui.physicalCenters" />{" "}<code data-testid="physical-centers">{centerKey(absoluteColors(current.state, current.frame.colors))}</code></p>
          <CubeNet state={current.state} frame={current.frame.colors} />
          <p className="state-code">{absoluteColors(current.state, current.frame.colors)}</p>
        </section>}
      </section>
      <section className="solver-right" aria-label={localize("ui.searchResults")}>
        <p className="sr-only" data-testid="method-proof">{complete ? <Text id="ui.proofZero" /> : result?.provenLength != null
          ? `Proven shortest · ${result.provenLength} ${result.provenLength === 1 ? "turn" : "turns"}` : <Text id="ui.proofMissing" />}</p>
        {!result && <div className="solver-panel empty-panel"><h2><Text id="ui.searchResults" /></h2><p>{loading ? <Text id="ui.searching" /> : complete
          ? <Text id="ui.continueGoal" /> : <Text id="ui.checkAndSearch" />}</p></div>}
        {result && <SubstepResults result={result} rows={analyzed.rows} selected={chosen?.algorithm ?? null}
          model={execution.model} fixedFrame reclassified={analyzed.reclassified} pending={analyzed.pending}
          activeProfile={summary} scope={scope} budget={result.budgetMs}
          onSelect={candidate => { setSelected(candidate); setPosition(0); focusCandidatePanel(); }} onSave={save} />}
        {selectionLost && <p role="status"><Text id="ui.selectionLost" /></p>}
        {shownCandidate && current && <SelectedCandidate candidate={shownCandidate} frame={current.frame} goal={descriptor.label}
          profile={settings.profile} position={position} seek={setPosition} save={save} next={next} fixedFrame />}
      </section>
    </div>
  </main>;
}
