"use client";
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
  ["legacy", "Legacy Reference Model"], ["stateful", "Stateful Execution Model v1 (Experimental)"],
  ["v2", "Evidence-grounded Execution Model v2"], ["v2.1", "Evidence-grounded Execution Model v2.1"],
] as const;
type ModelName = typeof MODELS[number][0];
type Profile = SubstepRequest["executionProfile"];

export function useMethodExecution() {
  const [model, setModel] = useState<ModelName>("legacy");
  const [sliceDemand, setSliceDemand] = useState(false);
  const [v1, setV1] = useState(() => executionProfileV1());
  const [v2, setV2] = useState(() => profileV2());
  const [v21, setV21] = useState(() => profile21());
  const profile = model === "v2.1" ? v21 : model === "v2" ? v2 : model === "stateful" ? v1 : undefined;
  return { model, setModel, sliceDemand, setSliceDemand, v1, setV1, v2, setV2, v21, setV21, profile };
}

export function MethodExecutionControls({ options, label = "Comparison model", allowSlices = true, onChange }: {
  options: ReturnType<typeof useMethodExecution>; label?: string; allowSlices?: boolean; onChange?: () => void;
}) {
  return <>
    <label>{label}<select value={options.model} onChange={event => {
      const model = MODELS.find(([value]) => value === event.target.value);
      if (model) { options.setModel(model[0]); onChange?.(); }
    }}>{MODELS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
    {options.model === "v2.1" ? <ExecutionProfile21Controls profile={options.v21} onChange={profile => { options.setV21(profile); onChange?.(); }} />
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
    if (profile.model === "evidence-grounded-execution-v2.1") return { v21: analyzeExecution21(replay, frame, profile, true) };
    if (profile.model === "evidence-grounded-execution-v2") return { v2: analyzeExecutionV2(replay, frame, profile, true) };
    return { v1: analyzeExecutionV1(replay, frame, profile, true) };
  }, [replay, frame, profile]);
  return trace?.v21 ? <ExecutionTrace21Panel result={trace.v21} position={position} /> : trace?.v2 ? <ExecutionTraceV2Panel result={trace.v2} position={position} />
    : trace?.v1 ? <ExecutionTracePanel result={trace.v1} position={position} /> : null;
}

export function executionSettingsLabel(profile: Profile, sliceDemand: boolean) {
  if (!profile) return sliceDemand ? "Legacy Reference Model · slice-demand-v1" : "Legacy Reference Model";
  if (profile.model === "evidence-grounded-execution-v2.1" || profile.model === "evidence-grounded-execution-v2") {
    return `${profile.model} · ${profile.handPreference} · ${profile.start}`;
  }
  return `Stateful Execution Model v1 · ${profile.handPreference} · ${profile.initialGrip}`;
}
