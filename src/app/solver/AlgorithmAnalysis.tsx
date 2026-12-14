"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Text, useLocale } from "@/components/i18n/Locale";
import { useMethodExecution, MethodExecutionControls, executionSettingsLabel } from "@/components/experimental-execution/MethodExecution";
import { EvaluationResultPanel } from "@/components/results/EvaluationResultPanel";
import { LocalSave } from "@/components/library/LocalSave";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { replayExecution } from "@/lib/cfop-solver/substep-frame";
import type { SubstepCandidate, SubstepResult } from "@/lib/cfop-solver/substep-types";
import { CUBE_FACES, executionCounts, parseExecutionAlgorithm } from "@/lib/cube/executionNotation";
import { applyPhysical, assertFixedFacelets, centerKey, fixedFrame, physicalMove } from "@/lib/goal-search/physical";
import { evaluateLocally } from "@/lib/local-compute/evaluateClient";
import { newAnalysisRecord } from "@/lib/local-library/records";
import { evaluationDocument } from "@/lib/ui/evaluateCube";
import type { UiEvaluateResultV1 } from "@/lib/ui/evaluateUiTypesV1";
import { SelectedCandidate, focusCandidatePanel } from "./SelectedCandidate";
import { SubstepResults } from "./substep-results";
import { useRetainedAnalysis } from "./retained-analysis";
import { QuickGuide } from "@/components/help/QuickGuide";

export function AlgorithmAnalysis({facelets}: {facelets: string}) {
  const { t } = useLocale();
  const execution = useMethodExecution();
  const [notation,setNotation] = useState("");
  const [captured,setCaptured] = useState<ReturnType<typeof analyze>>();
  const [selected,setSelected] = useState<string>();
  const [position,seek] = useState(0);
  const [error,setError] = useState<"input" | "notation" | "evaluation">();
  const [report,setReport] = useState<{facelets:string; result:UiEvaluateResultV1}>();
  const [expanded,setExpanded] = useState(false);
  const [page,setPage] = useState(0);
  const [trace,setTrace] = useState<string | null>(null);
  const [busy,setBusy] = useState(false);
  const job = useRef<ReturnType<typeof evaluateLocally> | null>(null);
  useEffect(() => () => { job.current?.cancel(); job.current = null; }, []);
  const settings = {profile:execution.profile, sliceDemand:execution.model === "legacy" && execution.sliceDemand};
  const data = useRetainedAnalysis(captured?.result ?? null, captured?.frame ?? null, settings, null);
  const chosen = data.rows.find(row => row.candidate.algorithm === selected);
  const validated = useMemo(() => { try { assertFixedFacelets(facelets); return true; } catch { return false; } }, [facelets]);
  const canonical = validated && centerKey(facelets) === "URFDLB";

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    if (!validated) { setError("input"); return; }
    try {
      const next = analyze(facelets, notation);
      setCaptured(next);
      setSelected(next.result.candidates[0]?.algorithm);
      seek(0);
    } catch { setError("notation"); }
  }

  async function runEvaluation() {
    if (!canonical || job.current) return;
    setError(undefined); setReport(undefined); setBusy(true);
    const active = evaluateLocally(facelets);
    job.current = active;
    try {
      const next = await active.result;
      if (job.current === active) setReport({facelets,result:next});
    } catch {
      if (job.current === active) setError("evaluation");
    } finally {
      if (job.current === active) { job.current = null; setBusy(false); }
    }
  }

  return <div className="analysis-workflow">
    <form className="solver-panel" onSubmit={submit}>
      <h2>Algorithm Analysis</h2>
      <QuickGuide topic="comparison" />
      <p><Text id="product.analysisHelp" /></p>
      <label>Algorithms
        <textarea rows={4} required maxLength={8192} value={notation} onChange={event => setNotation(event.target.value)}
          placeholder={"R U R' U'\nU R U' R'"} />
      </label>
      <details><summary>Execution Model</summary><MethodExecutionControls options={execution} /></details>
      <button className="primary-button" type="submit" disabled={!validated}>Compare algorithms</button>
      {!validated && <p role="status"><Text id="product.validCubeRequired" /></p>}
      {error && <p role="alert"><Text id={`product.analysisError.${error}`} /></p>}
    </form>
    {captured && captured.input !== facelets && <p role="status"><Text id="product.analysisSnapshot" /></p>}
    {captured && <SubstepResults result={captured.result} rows={data.rows} selected={selected ?? null} model={execution.model}
      reclassified={false} activeProfile={executionSettingsLabel(settings.profile,settings.sliceDemand)} scope={t("execution.entered")}
      budget={0} analysisOnly fixedFrame onSelect={candidate => { setSelected(candidate.algorithm); seek(0); focusCandidatePanel(); }} />}
    {chosen && captured && <SelectedCandidate key={chosen.candidate.algorithm} candidate={{...chosen.candidate,analysis:chosen.analysis}}
      frame={captured.frame} profile={execution.profile} position={position} seek={seek} fixedFrame />}
    <section className="solver-panel">
      <h2>Cube Evaluation</h2>
      <p><Text id="product.canonicalEvaluation" /></p>
      <button type="button" disabled={busy || !canonical} onClick={() => void runEvaluation()}>Run evaluation</button>
      {busy && <button type="button" onClick={() => { job.current?.cancel(); job.current = null; setBusy(false); }}>Cancel</button>}
      {report && <>
        <EvaluationResultPanel facelets={report.facelets} result={report.result} traceExpanded={expanded} tracePage={page} selectedTraceRecordId={trace}
          onTraceExpandedChange={setExpanded} onTracePageChange={setPage} onSelectTraceRecord={setTrace} />
        <LocalSave label="local.saveAnalysis" create={() => newAnalysisRecord(report.facelets, evaluationDocument(report.result), "DomainDemandV1", "browser")} />
      </>}
    </section>
  </div>;
}

function analyze(facelets: string, notation: string) {
  const centers = centerKey(facelets);
  const down = CUBE_FACES.find(face => face === centers[3])!;
  const front = CUBE_FACES.find(face => face === centers[2])!;
  const frame = fixedFrame(down,front);
  const starting = Array.from(facelets,color => CUBE_FACES[centers.indexOf(color)]).join("");
  const lines = notation.split("\n").map(line => line.trim()).filter(Boolean);
  if (!lines.length || lines.length > 8) throw new RangeError("Algorithm count");
  const candidates = new Map<string,SubstepCandidate>();
  for (const line of lines) {
    const moves = parseExecutionAlgorithm(line);
    if (!moves.length || moves.length > 100) throw new RangeError("Move count");
    const replay = replayExecution(starting,moves);
    let verified = starting;
    for (const [index,move] of moves.entries()) {
      verified = applyPhysical(verified,physicalMove(move).stickers);
      if (verified !== replay.playback[index + 1]) throw new Error("Replay does not agree.");
    }
    const algorithm = moves.join(" ");
    candidates.set(algorithm,{...executionCounts(moves), ...replay, algorithm, auf:null, analysis:analyzeSubstep(moves)});
  }
  const result: SubstepResult = {candidates:[...candidates.values()], status:"best-found", timedOut:false, provenLength:null,
    elapsedMs:0, frameColors:frame.colors, goalScope:"entered-algorithms-v1"};
  return {result,frame,input:facelets};
}
