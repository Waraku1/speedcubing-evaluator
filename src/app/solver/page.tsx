"use client";

import { CubePreview } from "@/components/playback/VerifiedPlayback";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CubeNet } from "@/components/cube/CubeNet";
import { MethodExecutionControls, executionSettingsLabel, useMethodExecution } from "@/components/experimental-execution/MethodExecution";
import { saveIndexedAlgorithm } from "@/lib/local-library/storage";
import { saveSolverCandidate } from "@/lib/algorithm-library/algorithmLibrary";
import { ALL_F2L_SLOTS, isF2LSlotSolved, type F2LSlot } from "@/lib/cfop-solver/detection";
import { canonicalPlaybackInput, SEARCH_MOVES, selectFrame } from "@/lib/cfop-solver/substep-frame";
import { prepareCfopGoal } from "@/lib/cfop-solver/substep-goal";
import { DEFAULT_EXTRA_TURNS, type SearchStage, type SearchStrategy, type SubstepCandidate,
  type SubstepRequest, type SubstepResult } from "@/lib/cfop-solver/substep-types";
import { assertPhysicallySolvableCubeFaceletsV1 } from "@/lib/cube/cubeFaceletValidationV1";
import { SOLVED_STATE } from "@/lib/cube/moves";
import { profile21 } from "@/lib/experimental-execution/v2_1/contracts";
import { exampleId, findExample, loadExample } from "@/lib/ui/solverExamples";
import { transferSolverInput, type SolverMethod } from "@/lib/ui/solverInput";
import { loadCFOPPlayback, type WorkbenchGoal, type WorkbenchMode, type WorkbenchResult } from "./cfop-playback";
import { MethodSolver, type FixedDraft } from "./MethodSolver";
import { CompletePlayback } from "./CompletePlayback";
import { CaseDetail } from "./CaseDetail";
import { classifyCfopCase } from "@/lib/cfop-cases/recognition";
import { Text, useLocale } from "@/components/i18n/Locale";
import { focusCandidatePanel, SelectedCandidate } from "./SelectedCandidate";
import { SolverInputPanel, cfopInputStatus, type InputDraft } from "./SolverInputPanel";
import { AdvancedSearch, FrameControls, SearchBudgetControl, SolverExamples, StrategyControl, TransferInput } from "./SolverControls";
import { useRetainedAnalysis, type AnalysisSettings } from "./retained-analysis";
import { SubstepResults } from "./substep-results";
import { goalWorkerClient } from "./goalWorkerClient";
import { useSearchBudget } from "./useSearchBudget";
import { productBudgetMilliseconds } from "@/lib/cfop-solver/timeBudget";
import { GOALS } from "@/lib/goal-search/registry";
import { beginScannerReturn, consumeSolverScan, type SolverView } from "@/lib/ui/scannerReturn";
import { scannerAvailable } from "@/lib/release/scannerAsset";
import { QuickGuide } from "@/components/help/QuickGuide";
import { AlgorithmAnalysis } from "./AlgorithmAnalysis";
import { recordSearch } from "@/lib/local-library/storage";
import "./solver.css";

// Compatible with the original Evaluator and scanner transfers.
const DETECTED_SCAN_STORAGE_KEY = "detectedCubeFaceletsV1";
type SolverMode = WorkbenchMode | SearchStage;
const INITIAL_INPUT = { facelets: SOLVED_STATE, basis: "canonical", down: "D", front: "F", entry: "editor", scramble: "", edited: false } as const satisfies InputDraft;
const INITIAL_FIXED = {
  roux: { ...INITIAL_INPUT, stage: "first-block", slot: "FR", strategy: "shortest", depth: "standard" },
  zz: { ...INITIAL_INPUT, stage: "eo", slot: "FR", strategy: "shortest", depth: "standard" },
} as const satisfies Record<"roux" | "zz", FixedDraft>;

export default function SolverPage() {
  const { t: localize } = useLocale();
  const router = useRouter();
  const [view,setView] = useState<SolverView>("full");
  const ingested = useRef(false);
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
  const [searchBudget, setSearchBudget] = useSearchBudget();
  const budget = productBudgetMilliseconds(searchBudget);

  const localSearch = useMemo(() => goalWorkerClient(), []);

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
    localSearch.dispose();
  }, [localSearch]);

  function applyExample(example: NonNullable<ReturnType<typeof findExample>>, confirmReplacement: boolean) {
    const target = example.method === "cfop" ? draft : fixed[example.method];
    if (confirmReplacement && target.edited && !window.confirm(localize("copy.confirmExample"))) return;
    const loaded = loadExample(example);
    reset();
    setTransferError("");
    setView("stage");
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
    if (ingested.current) return;
    ingested.current = true;
    const query = new URLSearchParams(window.location.search);
    if (query.get("view") === "analysis") setView("analysis");
    try {
      const imported = consumeSolverScan(sessionStorage,query.get("scan"));
      if (imported) {
        const context = imported.context;
        const input = {facelets:imported.draft.join(""), basis:"canonical", entry:"editor", scramble:"", edited:true} as const;
        if (context) {
          setView(context.view);
          setMethod(context.method);
          setGoal(context.goal);
          if (context.method === "cfop") {
            setDraft({...input, down:context.down, front:context.front});
            const stage = (["complete","partial","f2l","oll","pll"] as const).find(item => item === context.stage);
            setMode(stage ?? "complete");
            setSlot(context.slot); setDepth(context.depth); setStrategy(context.strategy);
            setExtraTurns(context.extra); setSlices(context.slices ?? true); setWide(context.wide ?? false); setRotations(context.rotations ?? false);
          } else {
            const method = context.method;
            const stage = GOALS.find(item => item.method === method && item.id === context.stage);
            if (stage) setFixed(current => ({...current,[method]:{...input,down:context.down,front:context.front,
              stage:stage.id,slot:context.slot,strategy:context.strategy,depth:context.depth,extra:context.extra}}));
          }
        } else {
          setDraft(current => ({...current,...input}));
        }
        requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('[data-testid="cube-net-editor"] [data-sticker-editable]')?.focus());
        if (query.has("scan")) {
          query.delete("scan");
          window.history.replaceState(window.history.state,"",query.size ? `/solver?${query}` : "/solver");
        }
        return;
      }
      if (query.has("scan")) {
        setError("product.scanExpired");
        return;
      }
    } catch {
      setError("product.scanExpired");
      return;
    }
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
      setError("execution.input");
    }
    // A route handoff is consumed once. Draft changes never reload it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function transferFrom(source: SolverMethod) {
    const existing = method === "cfop" ? draft : fixed[method];
    try {
      const input = transferSolverInput(source === "cfop" ? draft : fixed[source], method);
      if (existing.edited && !window.confirm(localize("copy.confirmTransfer"))) return;
      const updated = { ...input, entry: "facelets", scramble: "", edited: true } as const;
      reset(); setTransferError(""); setExamples(current => ({ ...current, [method]: undefined }));
      if (method === "cfop") setDraft(updated);
      else setFixed(current => ({ ...current, [method]: { ...current[method], ...updated } }));
      setRevision(value => value + 1);
    } catch {
      setTransferError("execution.input");
    }
  }

  const inputIssue = useMemo(() => cfopInputStatus(trimmed), [trimmed]);
  const goalIssue = useMemo(() => {
    if (inputIssue || mode === "complete" || mode === "partial") return "";
    try { prepareCfopGoal({ facelets: trimmed, down, front, stage: mode, slot, slices }); return ""; }
    catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      if (message.includes("クロス")) return "readiness.cross" as const;
      if (message.includes("F2L")) return "readiness.firstTwoLayers" as const;
      if (message.includes("PLL")) return "readiness.lastLayer" as const;
      return "readiness.goal" as const;
    }
  }, [inputIssue, mode, trimmed, down, front, slot, slices]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (operation.current !== null || inputIssue || goalIssue) return;
    reset();
    setLoading(true);

    if (mode !== "complete" && mode !== "partial") {
      try {
        const finish = () => { operation.current = null; setLoading(false); setCancelling(false); };
        const current = localSearch.start({
          facelets: trimmed, stage: mode, slot, slices, wide, rotations, depth, down, front,
          strategy, extraTurns: extraTurns ?? DEFAULT_EXTRA_TURNS[depth], experimentalSliceDemand: settings.sliceDemand,
          executionProfile: settings.profile, timeBudgetMs: budget,
        }, data => {
          if (operation.current !== current) return;
          if (data.type === "error") setError(data.message);
          else {
            setSubstep(data.result);
            if (data.type === "complete") void recordSearch({method:"cfop", stage:mode, status:data.result.status,
              elapsedMs:data.result.elapsedMs, verifiedCount:data.result.candidates.length, provenLength:data.result.provenLength ?? undefined}).catch(() => {});
          }
          if (data.type !== "progress") finish();
        }, finish);
        operation.current = current;
        setSearched(settings);
      } catch (cause) {
        stop(); setLoading(false); setError(cause instanceof Error ? cause.message : "探索に失敗しました。");
      }
      return;
    }

    const started = performance.now();
    const controller = new AbortController();
    const current = { stop: () => controller.abort() };
    operation.current = current;
    try {
      assertPhysicallySolvableCubeFaceletsV1(trimmed);
      const solved = await loadCFOPPlayback(trimmed, mode, goal, controller.signal, progress => {
        if (operation.current === current) setResult(progress);
      });
      if (operation.current === current) {
        setResult(solved);
        void recordSearch({method:"cfop", stage: solved.goal, status:"verified", elapsedMs: performance.now() - started,
          verifiedCount:solved.candidates.length}).catch(() => {});
      }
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
  const chosen = selected;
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
    return saveIndexedAlgorithm(false, JSON.stringify(settings.profile ?? { model: "legacy", sliceDemand: settings.sliceDemand }), storage => saveSolverCandidate(storage, {
      facelets: trimmed, stage: mode, slot, down, front,
    }, substep.frameColors, candidate));
  };
  const chosenRow = analyzed.rows.find(row => row.candidate.algorithm === chosen?.algorithm);
  const shownCandidate = chosen && chosenRow ? { ...chosen, analysis: chosenRow.analysis } : chosen;
  const inputCase = useMemo(() => {
    if (inputIssue || mode === "complete" || mode === "partial") return null;
    try {
      const { state, frameColors } = selectFrame(trimmed, down, front);
      return { state, frameColors, classification: classifyCfopCase(state, mode, slot) };
    } catch { return null; }
  }, [inputIssue, mode, trimmed, down, front, slot]);
  function chooseView(next: SolverView) {
    if (view === next) return;
    reset();
    setView(next);
    if (next !== "stage") setMethod("cfop");
    setMode(next === "stage" ? "f2l" : "complete");
  }
  function openScanner() {
    try {
      const current = method === "cfop" ? draft : fixed[method];
      const options = method === "cfop" ? {stage:mode,slot,strategy,depth,extra:extraTurns,slices,wide,rotations} : fixed[method];
      router.push(beginScannerReturn(sessionStorage, {method,view,goal,down:current.down,front:current.front,
        stage:options.stage,slot:options.slot,strategy:options.strategy,depth:options.depth,extra:options.extra,slices,wide,rotations}));
    } catch { setTransferError("product.scanExpired"); }
  }
  const toolbar = <>
    <div role="group" aria-label="Solver mode" className="solver-modes">
      {([["full","Full Solve"],["stage","Stage Search"],["analysis","Algorithm Analysis"]] as const).map(([id,label]) =>
        <button key={id} type="button" aria-pressed={view === id} onClick={() => chooseView(id)}>{label}</button>)}
    </div>
    {view === "stage" && <SolverExamples current={examples[method] ?? ""} onLoad={example => applyExample(example, true)}
      methodSelector={<div className="solver-method"><label>Method<select aria-label={localize("ui.methodAria")} value={method} onChange={event => {
        const value = event.target.value;
        if (value === "cfop" || value === "roux" || value === "zz") {
          reset(); setTransferError(""); setMethod(value);
        }
      }}><option value="cfop">CFOP</option><option value="roux">Roux</option><option value="zz">ZZ</option></select></label></div>} />}
  </>;
  const entryTools = <div className="solver-entry-tools">
    {scannerAvailable && <button type="button" onClick={openScanner} disabled={loading}>Scan cube</button>}
    <QuickGuide topic="input" />
  </div>;
  const transfer = <>{entryTools}<TransferInput key={method} method={method} onTransfer={transferFrom} disabled={method === "cfop" && loading} />
    {transferError && <p role="alert" className="error-message">{localize(transferError === "product.scanExpired" ? transferError : "execution.input")}</p>}</>;
  if (method !== "cfop") return <MethodSolver key={`${method}/${revision}`} method={method} draft={fixed[method]} execution={executions[method]}
    setDraft={change => {
      setFixed(current => ({ ...current, [method]: { ...current[method], ...change } }));
      if (change.facelets !== undefined || change.stage || change.down || change.front) setExamples(current => ({ ...current, [method]: undefined }));
    }} toolbar={toolbar} transfer={transfer} />;

  return <main className="app-main solver-shell" id="solver-main" tabIndex={-1}>
    <header className="solver-header"><div><h1 lang="en">Solver</h1><Link href="/demo">Guided Demo</Link></div></header>
    {toolbar}
    <div className="solver-layout">
      <section className="solver-left" aria-label={localize("ui.inputAndSearch")}>
        <SolverInputPanel key={revision} method="cfop" draft={draft} disabled={loading} onChange={(change, commit) => {
          if (commit) { reset(); setExamples(current => ({ ...current, cfop: undefined })); }
          setDraft(current => ({ ...current, ...change }));
        }} />
        {view === "stage" ? transfer : entryTools}
        {transferError && view !== "stage" && <p role="alert">{localize(transferError === "product.scanExpired" ? transferError : "execution.input")}</p>}
        {view === "analysis" && error && <p role="alert">{localize(error === "product.scanExpired" || error === "execution.input" ? error : "execution.failure")}</p>}
        {inputCase && view === "stage" && <section className="solver-panel">
          <h2><Text id="case.input" /></h2>
          <CaseDetail state={inputCase.state} frame={inputCase.frameColors} classification={inputCase.classification} />
        </section>}
        {!result && draft.entry !== "editor" && <section className="solver-panel state-panel">
          <div className="panel-heading"><h2><Text id="ui.inputState" /></h2><p><Text id="ui.inputCube" /></p></div>
          <CubeNet state={trimmed.padEnd(54, "?").slice(0, 54)} /><p className="state-code">{trimmed}</p>
        </section>}
      </section>
      <section className="solver-right" aria-label={localize("ui.solveResults")}>
        {view === "analysis" && <AlgorithmAnalysis facelets={trimmed} />}
        {view !== "analysis" && <form className="solver-panel input-panel" onSubmit={submit}>
          <div className="panel-heading"><h2><Text id="ui.goalAndSearch" /></h2><QuickGuide topic="search" /></div>
          <fieldset className="solver-inputs" disabled={loading}>
            <legend className="sr-only"><Text id="ui.goalSettings" /></legend>
            <div className="choice-row stage-choices" role="group" aria-label={localize("ui.solveMode")}>
              {([["complete", "Full Solve"], ["partial", "Partial Solve"], ["f2l", "F2L"], ["oll", "OLL"], ["pll", "PLL"]] as const)
                .filter(([value]) => view === "full" ? value === "complete" || value === "partial" : value !== "complete" && value !== "partial").map(([value]) =>
                <label key={value}><input type="radio" name="mode" value={value} checked={mode === value}
                  onChange={() => { reset(); setMode(value); setExamples(current => ({ ...current, cfop: undefined })); }} /> {localize(`copy.mode.${value}`)}</label>)}
            </div>
            {mode === "partial" && <label><Text id="ui.partialGoal" /><select value={goal} onChange={event => { reset(); setGoal(event.target.value as WorkbenchGoal); }}>
              <option value="cross">Cross</option><option value="f2l">F2L</option><option value="oll">OLL</option>
            </select></label>}
            {isSubstep && <>
              <SearchBudgetControl budget={searchBudget} update={setSearchBudget} />
              <StrategyControl strategy={strategy} onChange={value => { reset(); setStrategy(value); }} />
              <AdvancedSearch depth={depth} extra={extraTurns} strategy={strategy} onDepth={value => { reset(); setDepth(value); }}
                onExtra={value => { reset(); setExtraTurns(value); }}>
                <FrameControls input={draft} onChange={value => {
                  reset(); setDraft(current => ({ ...current, ...value, edited: true })); setExamples(current => ({ ...current, cfop: undefined }));
                }} />
                {mode === "f2l" && <label><Text id="ui.targetSlot" /><select value={slot} onChange={event => { reset(); setSlot(event.target.value as F2LSlot); }}>
                  {ALL_F2L_SLOTS.map(value => <option key={value}>{value}</option>)}
                </select></label>}
                <MethodExecutionControls options={cfopExecution} />
                <label className="slice-option"><input type="checkbox" checked={slices} onChange={event => { reset(); setSlices(event.target.checked); }} />{" "}<Text id="ui.sliceMoves" /></label>
                <label className="slice-option"><input type="checkbox" checked={wide} onChange={event => { reset(); setWide(event.target.checked); }} />{" "}<Text id="ui.wideMoves" /></label>
                <label className="slice-option"><input type="checkbox" checked={rotations} onChange={event => { reset(); setRotations(event.target.checked); }} />{" "}<Text id="ui.rotations" /></label>
              </AdvancedSearch>
            </>}
          </fieldset>
          {isSubstep && <div className="solver-settings-summary">
            <p><Text id="ui.normalizedFrame" />{down} / F={front}{mode === "f2l" && ` · ${slot}`}</p>
            <p><code>{alphabet}</code></p>
            {(wide || rotations) && <p><Text id="ui.replayVariants" />{" "}{wide && <Text id="ui.wide" />}{rotations && <Text id="ui.rotation" />}{" "}<Text id="ui.scopeAlphabet" /></p>}
            <p>{summary} · {budget / 1000}{" "}<Text id="ui.seconds" />{strategy === "multi-objective" && ` · ${localize("copy.status.extra", {n: extraTurns ?? DEFAULT_EXTRA_TURNS[depth]})}`}</p>
          </div>}
          <p role="status" className="input-readiness" data-testid="goal-readiness">{inputIssue ? localize(inputIssue) : goalIssue ? localize(goalIssue, {stage: mode.toUpperCase()}) : <Text id="ui.inputValidated" />}</p>
          <div className="search-controls">
            <button className="primary-button" type="submit" disabled={loading || Boolean(inputIssue || goalIssue)}>{isSubstep
              ? (analyzed.reclassified ? <Text id="ui.rerun" /> : <Text id="ui.startSearch" />) : <Text id="ui.startSolve" />}</button>
            {loading && <button type="button" disabled={cancelling} onClick={() => {
              if (isSubstep) { operation.current?.cancel?.(); setCancelling(true); }
              else { stop(); setLoading(false); setResult(current => current && {...current, pending: false, cancelled: true}); }
            }}>{cancelling ? <Text id="ui.cancelling" /> : <Text id="ui.cancelSearch" />}</button>}
          </div>
          {loading && !substep && <p role="status" data-testid="solver-loading">{isSubstep ? <Text id="ui.searching" /> : <Text id="ui.solving" />}</p>}
          {error && <p role="alert" className="error-message">{localize(error === "product.scanExpired" || error === "execution.input" ? error : "execution.failure")}</p>}
        </form>}
        {view !== "analysis" && !result && !substep && !inputIssue && <section className="solver-panel preview-panel">
          <div className="panel-heading"><h2>3D Preview</h2><span>CFOP · {isSubstep ? down : "D"} / {isSubstep ? front : "F"}</span></div>
          <CubePreview state={trimmed} label={localize("ui.inputState")} />
        </section>}
        {substep && <SubstepResults result={substep} selected={chosen?.algorithm ?? null}
          rows={analyzed.rows} model={cfopExecution.model} reclassified={analyzed.reclassified} pending={analyzed.pending}
          activeProfile={summary} scope={proofScope} budget={budget}
          onSelect={candidate => { setSelected(candidate); setPosition(0); focusCandidatePanel(); }} onSave={save} />}
        {selectionLost && <p role="status"><Text id="ui.selectionLost" /></p>}
        {canContinue && !chosen && <button type="button" onClick={continueCfop}><Text id="ui.continueCfop" /></button>}
        {shownCandidate && frame && <SelectedCandidate candidate={shownCandidate} frame={frame}
          goal={`CFOP ${mode.toUpperCase()}${mode === "f2l" ? ` · ${slot}` : ""}`}
          profile={settings.profile} position={position} seek={setPosition} save={save}
          next={canContinue ? { label: "Continue CFOP", action: continueCfop } : undefined} />}
        {result && <CompletePlayback result={result} />}
      </section>
    </div>
  </main>;
}
