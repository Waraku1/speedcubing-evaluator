"use client";
import { isCoverage, costs, alternate22, detailed22, coverageAnalysis } from "@/lib/experimental-execution/coverage";
import { Text } from "@/components/i18n/Locale";

import { useMemo, useState } from "react";
import type { SubstepRequest } from "@/lib/cfop-solver/substep-types";
import type { ExecutionMove } from "@/lib/cube/executionNotation";
import { executionProfileV1, type SolvingFrameV1 } from "@/lib/experimental-execution/contracts";
import { analyzeExecutionV1 } from "@/lib/experimental-execution/simulate";
import { profileV2 } from "@/lib/experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "@/lib/experimental-execution/v2/simulate";
import { profile21 } from "@/lib/experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "@/lib/experimental-execution/v2_1/simulate";
import { ExecutionProfileControls, ExecutionTracePanel } from "./ExecutionModelPanel";
import { ExecutionProfileV2Controls, ExecutionTraceV2Panel } from "./ExecutionModelV2Panel";
import { ExecutionProfile21Controls, ExecutionTrace21Panel } from "./ExecutionModel21Panel";

const MODELS = [
  ["cost","Reference Cost v1"], ["v2.2","Evidence-grounded v2.2 + assumptions"],
  ["legacy", "Legacy Reference Model"], ["stateful", "Stateful Execution Model v1 (Experimental)"],
  ["v2", "Evidence-grounded Execution Model v2"], ["v2.1", "Evidence-grounded Execution Model v2.1"],
] as const;
type ModelName = typeof MODELS[number][0];
type Profile = SubstepRequest["executionProfile"];

export function useMethodExecution(savedModel?:string) {
  const [model, setModel] = useState<ModelName>(() => {
    if (savedModel === JSON.stringify(costs)) return "cost";
    if (savedModel === JSON.stringify(detailed22) || savedModel === JSON.stringify(alternate22)) return "v2.2";
    return "legacy";
  });
  const [alternate,setAlternate]=useState(savedModel === JSON.stringify(alternate22));
  const [sliceDemand, setSliceDemand] = useState(false);
  const [v1, setV1] = useState(() => executionProfileV1());
  const [v2, setV2] = useState(() => profileV2());
  const [v21, setV21] = useState(() => profile21());
  const profile = model === "cost" ? costs : model === "v2.2" ? (alternate ? alternate22 : detailed22) : model === "v2.1" ? v21 : model === "v2" ? v2 : model === "stateful" ? v1 : undefined;
  return { model, setModel, alternate,setAlternate, sliceDemand, setSliceDemand, v1, setV1, v2, setV2, v21, setV21, profile };
}

export function MethodExecutionControls({ options, label = "Comparison model", allowSlices = true, onChange }: {
  options: ReturnType<typeof useMethodExecution>; label?: string; allowSlices?: boolean; onChange?: () => void;
}) {
  return <>
    <label>{label}<select value={options.model} onChange={event => {
      const model = MODELS.find(([value]) => value === event.target.value);
      if (model) { options.setModel(model[0]); onChange?.(); }
    }}>{MODELS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
    {options.model==="v2.2" && <label>Technique policy<select value={options.alternate?"alternate":"catalog"}
      onChange={event=>options.setAlternate(event.target.value==="alternate")}>
      <option value="catalog">Catalog first</option><option value="alternate">Alternate hand drive · split half turns</option>
    </select></label>}
    {isCoverage(options.profile) ? <small><Text id={options.model === "cost" ? "cost.note" : "cost.detail"} /></small> : options.model === "v2.1" ? <ExecutionProfile21Controls profile={options.v21} onChange={profile => { options.setV21(profile); onChange?.(); }} />
      : options.model === "v2" ? <ExecutionProfileV2Controls profile={options.v2} onChange={profile => { options.setV2(profile); onChange?.(); }} />
      : options.model === "stateful" ? <ExecutionProfileControls profile={options.v1} onChange={profile => { options.setV1(profile); onChange?.(); }} />
      : allowSlices && <label className="slice-option"><input type="checkbox" checked={options.sliceDemand} onChange={event => {
        options.setSliceDemand(event.target.checked); onChange?.();
      }} />{" "}<Text id="ui.experimentalSlices" /></label>}
  </>;
}

export function MethodExecutionTrace({ replay, frame, profile, position }: {
  replay: { moves: readonly ExecutionMove[]; playback: readonly string[] }; frame: SolvingFrameV1; profile: Profile; position?: number;
}) {
  const trace = useMemo(() => {
    if (!profile) return null;
    if (isCoverage(profile)) return {coverage:coverageAnalysis(replay,frame,profile)};
    if (profile.model === "evidence-grounded-execution-v2.1") return { v21: analyzeExecution21(replay, frame, profile, true) };
    if (profile.model === "evidence-grounded-execution-v2") return { v2: analyzeExecutionV2(replay, frame, profile, true) };
    return { v1: analyzeExecutionV1(replay, frame, profile, true) };
  }, [replay, frame, profile]);
  return trace?.coverage ? <CoverageTrace analysis={trace.coverage} position={position} /> : trace?.v21 ? <ExecutionTrace21Panel result={trace.v21} position={position} /> : trace?.v2 ? <ExecutionTraceV2Panel result={trace.v2} position={position} />
    : trace?.v1 ? <ExecutionTracePanel result={trace.v1} position={position} /> : null;
}

export function executionSettingsLabel(profile: Profile, sliceDemand: boolean) {
  if (isCoverage(profile)) return profile.model + ("policy" in profile ? " · "+profile.policy : "");
  if (!profile) return sliceDemand ? "Legacy Reference Model · slice-demand-v1" : "Legacy Reference Model";
  if (profile.model === "evidence-grounded-execution-v2.1" || profile.model === "evidence-grounded-execution-v2") {
    return `${profile.model} · ${profile.handPreference} · ${profile.start}`;
  }
  return `Stateful Execution Model v1 · ${profile.handPreference} · ${profile.initialGrip}`;
}

export function CoverageTrace({analysis,position}: {analysis:ReturnType<typeof coverageAnalysis>;position?:number}) {
  const {axes,values,trace,steps}=analysis;
  const display=(value:number|null)=>value===null?"UNKNOWN":Number(value.toFixed(3));
  return <div className="execution-trace">
    <strong>{executionSettingsLabel(analysis.profile,false)}</strong>
    <p><Text id={trace ? "cost.detail" : "cost.note"} /></p>
    <ul>{axes.map(({label},i)=><li key={label}>{label} · {display(values[i])}</li>)}</ul>
    <details><summary><Text id="ui.perAction" /></summary>
      <ol className="execution-steps">{steps.map((row,index)=>{
        const step=trace?.[index];
        return <li key={index} aria-current={position===index+1?"step":undefined}>
          {index+1}. {analysis.moves[index]} · {row.map(display).join(" / ")}
          {step ? <>
            <p>{step.token} · {step.technique?.id} · {step.technique?.claims.join(", ") || "MODEL_ASSUMPTION"}</p>
            <p>{step.before.hold.value ?? "UNKNOWN"} → {step.after.hold.value ?? "UNKNOWN"}</p>
            {step.events.map((event,i)=><p key={i}>{event.kind} · {event.mechanism?.value} {event.hand.value ?? "UNKNOWN"} · {event.detail.evidence}</p>)}
            <p>{step.observations.fingerEngagements.value ?? "UNKNOWN"} Finger · {step.observations.contactChanges.value ?? "UNKNOWN"} Contact</p>
            <p>Alternatives · {step.alternatives.join(", ")}</p>
          </> : " · MODEL_ASSUMPTION"}
        </li>;
      })}</ol>
    </details>
  </div>;
}
