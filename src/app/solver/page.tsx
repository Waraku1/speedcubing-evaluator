"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { assertValidCubeState } from "@/lib/cfop-solver/state-adapter";
import type { WorkbenchGoal, WorkbenchMode, WorkbenchResult } from "@/lib/cfop-solver/workbench";
import { DemandDetails, SubstepResults } from "./substep-results";
import { CUBE_FACES, OPPOSITE, type CandidateAnalysis, type CubeFace, type SearchStage, type SubstepCandidate, type SubstepMessage, type SubstepRequest, type SubstepResult } from "@/lib/cfop-solver/substep-types";
import { ALL_F2L_SLOTS, type F2LSlot } from "@/lib/cfop-solver/detection";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { EXPERIMENTAL_SLICE_PROFILE_V1 } from "@/lib/evaluator/physics/SliceExecutionProfile";
import "./solver.css";

const SOLVED = "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB";
// Retain compatibility with earlier scanner builds that stored a solver input.
const DETECTED_SCAN_STORAGE_KEY = "detectedCubeFaceletsV1";
type SolverMode = WorkbenchMode | SearchStage;
const COLORS: Record<string, string> = { U: "#fafafa", R: "#ef4444", F: "#10b981", D: "#fbbf24", L: "#f97316", B: "#3b82f6" };

function CubeNet({ state, frame }: { state: string; frame?: Record<CubeFace, CubeFace> }) {
  return <div className="cube-net" aria-label="現在のキューブ状態" data-testid="cube-face-editor">
    {CUBE_FACES.map((face, index) => <div className={`cube-face face-${face}`} key={face}>
      <span>{face}</span><div className="face-grid">{state.slice(index * 9, index * 9 + 9).split("").map((color, i) =>
        <i key={i} style={{ background: COLORS[frame?.[color as CubeFace] ?? color] ?? "#334155" }} aria-label={`${face}${i + 1}: ${color}`} />)}</div>
    </div>)}
  </div>;
}

function PlaybackControls({ position, length, seek }: {
  position: number;
  length: number;
  seek: (position: number) => void;
}) {
  return <div className="step-controls">
    <button type="button" onClick={() => seek(position - 1)} disabled={position === 0} data-testid="previous-step-button">← 前へ</button>
    <button type="button" onClick={() => seek(position + 1)} disabled={position >= length} data-testid="next-step-button">次へ →</button>
  </div>;
}

export default function SolverPage() {
  const [facelets, setFacelets] = useState(SOLVED);
  const [mode, setMode] = useState<SolverMode>("complete");
  const [goal, setGoal] = useState<WorkbenchGoal>("cross");
  const [result, setResult] = useState<WorkbenchResult | null>(null);
  const [position, setPosition] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [slot, setSlot] = useState<F2LSlot>("FR");
  const [slices, setSlices] = useState(true);
  const [depth, setDepth] = useState<SubstepRequest["depth"]>("standard");
  const [down, setDown] = useState<CubeFace>("D");
  const [front, setFront] = useState<CubeFace>("F");
  const [substep, setSubstep] = useState<SubstepResult | null>(null);
  const [selected, setSelected] = useState<SubstepCandidate | null>(null);
  const [cancelled, setCancelled] = useState(false);
  const [experimentalSliceDemand, setExperimentalSliceDemand] = useState(false);
  const operation = useRef<{ stop: () => void } | null>(null);
  const isSubstep = mode !== "complete" && mode !== "partial";

  function stop() {
    const current = operation.current;
    operation.current = null;
    current?.stop();
  }

  function reset() {
    stop();
    setLoading(false);
    setCancelled(false);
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
    const transferred = sessionStorage.getItem(DETECTED_SCAN_STORAGE_KEY);
    if (!transferred) return;
    sessionStorage.removeItem(DETECTED_SCAN_STORAGE_KEY);
    try {
      assertValidCubeState(transferred);
      setFacelets(transferred);
      setResult(null);
      setPosition(0);
    } catch {
      setError("スキャン状態を読み込めませんでした。検出画面で色を確認してください。");
    }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    reset();
    setLoading(true);
    const trimmed = facelets.trim().toUpperCase();

    if (mode !== "complete" && mode !== "partial") {
      try {
        assertValidCubeState(trimmed);
        const worker = new Worker(new URL("./substep.worker.ts", import.meta.url), { type: "module" });
        const current = { stop: () => worker.terminate() };
        operation.current = current;
        const finish = () => { stop(); setLoading(false); };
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
        worker.postMessage({ facelets: trimmed, stage: mode, slot, slices, depth, down, front } satisfies SubstepRequest);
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
      const response = await fetch("/api/cfop", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ facelets: trimmed, mode, goal }), signal: controller.signal });
      const payload = await response.json();
      if (operation.current !== current) return;
      if (!response.ok || !payload.success) throw new Error(payload.error?.message ?? "計算に失敗しました。");
      setResult(payload.data as WorkbenchResult);
    } catch (cause) {
      if (operation.current === current) setError(cause instanceof Error ? cause.message : "通信に失敗しました。");
    } finally {
      if (operation.current === current) {
        operation.current = null;
        setLoading(false);
      }
    }
  }

  const sliceAnalyses = useMemo(() => {
    const analyses = new Map<string, CandidateAnalysis>();
    if (experimentalSliceDemand && substep) {
      for (const candidate of substep.candidates) {
        if (candidate.analysis.status === "unsupported") {
          analyses.set(candidate.algorithm, analyzeSubstep(candidate.moves, EXPERIMENTAL_SLICE_PROFILE_V1));
        }
      }
    }
    return analyses;
  }, [experimentalSliceDemand, substep]);

  const selectedAnalysis = selected && (sliceAnalyses.get(selected.algorithm) ??
    (experimentalSliceDemand && selected.analysis.status === "unsupported"
      ? analyzeSubstep(selected.moves, EXPERIMENTAL_SLICE_PROFILE_V1)
      : selected.analysis));

  const currentState = selected?.playback[position] ??
    (result ? (position === 0 ? result.initialState : result.steps[position - 1]?.stateAfter ?? result.finalState) : facelets.trim().toUpperCase());
  const currentStep = result && position > 0 ? result.steps[position - 1] : null;
  return <main className="solver-shell">
    <header className="solver-header"><div><p className="eyebrow">SPEEDCUBING EVALUATOR / WORKBENCH</p><h1>CFOP Solver</h1><p>キューブ状態から、段階ごとの手順と実行しやすさを確認します。</p></div><a href="/detect">カメラ検出へ ↗</a></header>
    <div className="solver-layout">
      <section className="solver-left" aria-label="入力と状態">
        <form className="solver-panel input-panel" onSubmit={submit}>
          <div className="panel-heading"><span className="panel-index">01</span><div><h2>入力と到達目標</h2><p>URFDLB順、各面9文字の54面入力</p></div></div>
          <label htmlFor="facelets">キューブ状態</label>
          <textarea id="facelets" data-testid="state-string-input" spellCheck={false} disabled={loading && !isSubstep} value={facelets} onChange={(event) => { reset(); setFacelets(event.target.value); }} rows={3} aria-describedby="facelet-help" />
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
            <label>探索の深さ<select value={depth} onChange={event => { reset(); setDepth(event.target.value as SubstepRequest["depth"]); }}>
              <option value="standard">Standard Search</option><option value="deep">Deep Search</option>
            </select></label>
            <label className="slice-option"><input type="checkbox" checked={slices} onChange={event => { reset(); setSlices(event.target.checked); }} /> Include Slice Moves · M/E/S を含める</label>
            <small>外層・中央層ともに、90° と 180° を 1 手と数えます。</small>
          </>}
          <div className="search-controls">
            <button className="primary-button" type="submit" disabled={loading}>{isSubstep ? "Search · 候補を探索" : "Solve · 解法を計算"}</button>
            {loading && isSubstep && <button type="button" onClick={() => { stop(); setLoading(false); setCancelled(true); }}>Cancel · 中止</button>}
          </div>
          {loading && !substep && <p role="status" data-testid="solver-loading">{isSubstep ? "探索中…" : "計算中…"}</p>}
          {cancelled && !substep && <p role="status">探索をキャンセルしました</p>}
          {error && <p role="alert" className="error-message">{error}</p>}
        </form>
        <section className="solver-panel state-panel"><div className="panel-heading"><span className="panel-index">02</span><div><h2>キューブ状態</h2><p>{selected ? `手順 ${position} / ${selected.moves.length}` : result ? `手順 ${position} / ${result.steps.length}` : "入力プレビュー"}</p></div></div><CubeNet state={currentState.padEnd(54, "?").slice(0, 54)} frame={selected ? substep?.frameColors : undefined} /><p className="state-code">{currentState}</p></section>
      </section>
      <section className="solver-right" aria-label="解法結果">
        {!result && !substep && !loading && <div className="solver-panel empty-panel"><span className="panel-index">03</span><h2>解法結果</h2><p>状態と到達目標を指定して計算してください。</p></div>}
        {substep && <SubstepResults result={substep} selected={selected?.algorithm ?? null} cancelled={cancelled}
          sliceAnalyses={sliceAnalyses} experimentalSliceDemand={experimentalSliceDemand}
          onExperimentalSliceDemandChange={setExperimentalSliceDemand}
          onSelect={candidate => { setSelected(candidate); setPosition(0); }} />}
        {selected && selectedAnalysis && <section className="solver-panel" aria-label="候補の再生と AES 分析">
          <div className="panel-heading"><div><h2>候補の再生と AES 分析</h2>
            <p data-testid="current-step">{position === 0 ? "開始状態" : `${position} / ${selected.moves.length} · ${selected.moves[position - 1]}`}</p>
          </div></div>
          <code className="all-moves">{selected.algorithm}</code>
          <PlaybackControls position={position} length={selected.moves.length} seek={setPosition} />
          <details className="demand-details"><summary>AES Demand の詳細</summary><DemandDetails candidate={selected} analysis={selectedAnalysis} /></details>
        </section>}
        {result && <div data-testid="solve-result">
          <section className="solver-panel"><div className="panel-heading"><span className="panel-index">03</span><div><h2>段階</h2><p>{result.alreadyReached ? "目標達成済み · 手順なし" : result.mode === "complete" && result.solved ? "完成を検証済み" : `${result.goal.toUpperCase()} に到達 · 部分解はここで終了`}</p></div></div>
            <div className="phase-list">{result.phases.map((phase) => <div className="phase-row" key={phase.phase}><strong>{phase.phase.toUpperCase()}</strong><span>{phase.htm} HTM</span><code>{phase.moves.join(" ") || "手順なし"}</code></div>)}</div>
          </section>
          <section className="solver-panel"><div className="panel-heading"><span className="panel-index">04</span><div><h2>現在手順</h2><p data-testid="current-step">{position === 0 ? "開始状態" : `${position} / ${result.steps.length} · ${currentStep?.label}`}</p></div></div>
            <div className="current-moves">{currentStep?.moves.join(" ") || "手順を進めてください"}</div>
            <PlaybackControls position={position} length={result.steps.length} seek={setPosition} />
            <p className="small-note">{currentStep ? `${currentStep.phase.toUpperCase()} · ${currentStep.htm} HTM` : "各ステップ後の状態を表示します"}</p>
          </section>
          <section className="solver-panel"><div className="panel-heading"><span className="panel-index">05</span><div><h2>全体手順</h2><p>{result.moves.length} HTM · {result.goal.toUpperCase()}まで</p></div></div><code className="all-moves" data-testid="moves-display">{result.moves.join(" ") || "目標達成済み · 手順なし"}</code></section>
          <section className="solver-panel"><div className="panel-heading"><span className="panel-index">06</span><div><h2>Evaluator評価</h2><p>表示・再生する全体手順を評価</p></div></div>
            <div className="score">{(result.evaluator.humanEfficiencyScore * 100).toFixed(1)}<span> / 100</span></div>
            <p>人間工学スコアを優先し、同点ならHTMが少ない候補を選択。</p><p>有効候補 {result.optimization.validCandidates} 件 · 採用: {result.optimization.selected === "original" ? "元手順" : "段階内の隣接回転整理"}。{result.optimization.validCandidates === 1 ? "候補内評価。" : "検証済み候補内で比較。"}全体最適・最短解は保証しません。</p>
            <code className="evaluated-moves">評価対象: {result.evaluator.evaluatedMoves.join(" ") || "空手順"}</code>
          </section>
        </div>}
      </section>
    </div>
  </main>;
}
