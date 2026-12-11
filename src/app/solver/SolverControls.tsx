"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import { useState, type ReactNode } from "react";
import { CUBE_FACES, OPPOSITE, type CubeFace } from "@/lib/cube/executionNotation";
import { SOLVER_EXAMPLES, exampleId, findExample } from "@/lib/ui/solverExamples";
import type { SolverInput, SolverMethod } from "@/lib/ui/solverInput";
import { DEFAULT_EXTRA_TURNS, type SearchStrategy } from "@/lib/cfop-solver/substep-types";

export function SolverExamples({ current, onLoad, methodSelector }: {
  current: string; onLoad: (item: NonNullable<ReturnType<typeof findExample>>) => void; methodSelector: ReactNode;
}) {
  const { t: localize } = useLocale();
  const [choice, setChoice] = useState(SOLVER_EXAMPLES[0]);
  const example = findExample(current);
  return <section className="solver-toolbar" aria-label={localize("ui.solverWorkflow")}>
    {methodSelector}
    <div className="solver-example-controls">
      <label><Text id="ui.examples" /><select aria-label={localize("ui.examplesAria")} value={exampleId(choice)} onChange={event => {
        const item = findExample(event.target.value);
        if (item) setChoice(item);
      }}>{SOLVER_EXAMPLES.map(item => <option value={exampleId(item)} key={exampleId(item)}>{item.label}</option>)}</select></label>
      <button type="button" onClick={() => onLoad(choice)}><Text id="ui.loadExample" /></button>
    </div>
    {example && <p className="example-loaded" role="status" data-testid="loaded-example">
      <strong>{example.label}</strong> · {localize(`copy.example.${example.id}`)} <code>{example.scramble}</code>{" "}<Text id="ui.exampleSearch" /></p>}
  </section>;
}

const methodName = { cfop: "CFOP", roux: "Roux", zz: "ZZ" };

export function TransferInput({ method, onTransfer, disabled }: {
  method: SolverMethod; onTransfer: (source: SolverMethod) => void; disabled: boolean;
}) {
  const choices = (["cfop", "roux", "zz"] as const).filter(item => item !== method);
  const [from, setFrom] = useState<SolverMethod>(choices[0]);
  return <details className="input-transfer">
    <summary><Text id="ui.copyFromMethod" /></summary>
    <label><Text id="ui.copySource" /><select value={from} onChange={event => {
      const next = choices.find(item => item === event.target.value);
      if (next) setFrom(next);
    }}>{choices.map(item => <option value={item} key={item}>{methodName[item]}</option>)}</select></label>
    <p className="small-note">{method === "cfop" ? <Text id="ui.copyCanonical" /> : <Text id="ui.copyFrame" />}</p>
    <button type="button" disabled={disabled} onClick={() => onTransfer(from)}><Text id="ui.copyInput" /></button>
  </details>;
}

export function FrameControls({ input, onChange }: {
  input: Pick<SolverInput, "down" | "front">; onChange: (next: Pick<SolverInput, "down" | "front">) => void;
}) {
  const { t: localize } = useLocale();
  return <div className="frame-controls">
    <label><Text id="ui.targetDown" /><select aria-label={localize("ui.targetDownAria")} value={input.down} onChange={event => {
      const down = event.target.value as CubeFace;
      const front = input.front === down || input.front === OPPOSITE[down]
        ? CUBE_FACES.find(face => face !== down && face !== OPPOSITE[down])! : input.front;
      onChange({ down, front });
    }}>{CUBE_FACES.map(face => <option key={face}>{face}</option>)}</select></label>
    <label><Text id="ui.targetFront" /><select aria-label={localize("ui.targetFrontAria")} value={input.front} onChange={event => onChange({ down: input.down, front: event.target.value as CubeFace })}>
      {CUBE_FACES.filter(face => face !== input.down && face !== OPPOSITE[input.down]).map(face => <option key={face}>{face}</option>)}
    </select></label>
  </div>;
}

export function StrategyControl({ strategy, onChange }: { strategy: SearchStrategy; onChange: (value: SearchStrategy) => void }) {
  const { t: localize } = useLocale();
  return <label><Text id="ui.strategy" /><select aria-label={localize("ui.strategyAria")} value={strategy} onChange={event =>
    onChange(event.target.value === "multi-objective" ? "multi-objective" : "shortest")}>
    <option value="shortest"><Text id="ui.shortestSearch" /></option><option value="multi-objective"><Text id="ui.multiSearch" /></option>
  </select></label>;
}

export function AdvancedSearch({ depth, extra, strategy, onDepth, onExtra, children }: {
  depth: "standard" | "deep"; extra: number | undefined; strategy: SearchStrategy;
  onDepth: (depth: "standard" | "deep") => void; onExtra: (extra: number) => void; children: ReactNode;
}) {
  const { t: localize } = useLocale();
  return <details className="search-advanced">
    <summary><Text id="ui.advanced" /></summary>
    {children}
    <label><Text id="ui.depth" /><select aria-label={localize("ui.depthAria")} value={depth} onChange={event => onDepth(event.target.value === "deep" ? "deep" : "standard")}>
      <option value="standard"><Text id="ui.standard" /></option><option value="deep"><Text id="ui.deep" /></option>
    </select></label>
    {strategy === "multi-objective" && <label><Text id="ui.extra" /><select aria-label={localize("ui.extraAria")}
      value={extra ?? DEFAULT_EXTRA_TURNS[depth]} onChange={event => onExtra(Number(event.target.value))}>
      {[0, 1, 2, 3, 4].map(value => <option key={value} value={value}>+{value}</option>)}
    </select></label>}
  </details>;
}
