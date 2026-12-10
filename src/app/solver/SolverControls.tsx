"use client";

import { useState, type ReactNode } from "react";
import { CUBE_FACES, OPPOSITE, type CubeFace } from "@/lib/cube/executionNotation";
import { SOLVER_EXAMPLES, exampleId, findExample } from "@/lib/ui/solverExamples";
import type { SolverInput, SolverMethod } from "@/lib/ui/solverInput";
import { DEFAULT_EXTRA_TURNS, type SearchStrategy } from "@/lib/cfop-solver/substep-types";

export function SolverExamples({ current, onLoad, methodSelector }: {
  current: string; onLoad: (item: NonNullable<ReturnType<typeof findExample>>) => void; methodSelector: ReactNode;
}) {
  const [choice, setChoice] = useState(SOLVER_EXAMPLES[0]);
  const example = findExample(current);
  return <section className="solver-toolbar" aria-label="探索ワークフロー">
    {methodSelector}
    <div className="solver-example-controls">
      <label>検証済みの例<select aria-label="Verified examples" value={exampleId(choice)} onChange={event => {
        const item = findExample(event.target.value);
        if (item) setChoice(item);
      }}>{SOLVER_EXAMPLES.map(item => <option value={exampleId(item)} key={exampleId(item)}>{item.label}</option>)}</select></label>
      <button type="button" onClick={() => onLoad(choice)}>例を読み込む</button>
    </div>
    {example && <p className="example-loaded" role="status" data-testid="loaded-example">
      <strong>{example.label}</strong> · {example.description} <code>{example.scramble}</code> · 検索はボタンを押すと開始します。
    </p>}
  </section>;
}

const methodName = { cfop: "CFOP", roux: "Roux", zz: "ZZ" };

export function TransferInput({ method, onTransfer, disabled }: {
  method: SolverMethod; onTransfer: (source: SolverMethod) => void; disabled: boolean;
}) {
  const choices = (["cfop", "roux", "zz"] as const).filter(item => item !== method);
  const [from, setFrom] = useState<SolverMethod>(choices[0]);
  return <details className="input-transfer">
    <summary>別のメソッドの入力をコピー</summary>
    <label>コピー元<select value={from} onChange={event => {
      const next = choices.find(item => item === event.target.value);
      if (next) setFrom(next);
    }}>{choices.map(item => <option value={item} key={item}>{methodName[item]}</option>)}</select></label>
    <p className="small-note">{method === "cfop" ? "物理的に有効な状態を標準センターに戻してコピーします。元の入力は保持されます。" : "面の配置と入力基準、D/F の目標色をまとめてコピーします。"}</p>
    <button type="button" disabled={disabled} onClick={() => onTransfer(from)}>入力をコピー</button>
  </details>;
}

export function FrameControls({ input, onChange }: {
  input: Pick<SolverInput, "down" | "front">; onChange: (next: Pick<SolverInput, "down" | "front">) => void;
}) {
  return <div className="frame-controls">
    <label>D の目標色<select aria-label="Target D color" value={input.down} onChange={event => {
      const down = event.target.value as CubeFace;
      const front = input.front === down || input.front === OPPOSITE[down]
        ? CUBE_FACES.find(face => face !== down && face !== OPPOSITE[down])! : input.front;
      onChange({ down, front });
    }}>{CUBE_FACES.map(face => <option key={face}>{face}</option>)}</select></label>
    <label>F の目標色<select aria-label="Target F color" value={input.front} onChange={event => onChange({ down: input.down, front: event.target.value as CubeFace })}>
      {CUBE_FACES.filter(face => face !== input.down && face !== OPPOSITE[input.down]).map(face => <option key={face}>{face}</option>)}
    </select></label>
  </div>;
}

export function StrategyControl({ strategy, onChange }: { strategy: SearchStrategy; onChange: (value: SearchStrategy) => void }) {
  return <label>探索方式<select aria-label="Search strategy" value={strategy} onChange={event =>
    onChange(event.target.value === "multi-objective" ? "multi-objective" : "shortest")}>
    <option value="shortest">Shortest Search</option><option value="multi-objective">Multi-objective Search</option>
  </select></label>;
}

export function AdvancedSearch({ depth, extra, strategy, onDepth, onExtra, children }: {
  depth: "standard" | "deep"; extra: number | undefined; strategy: SearchStrategy;
  onDepth: (depth: "standard" | "deep") => void; onExtra: (extra: number) => void; children: ReactNode;
}) {
  return <details className="search-advanced">
    <summary>詳細設定 <span lang="en">Advanced settings</span></summary>
    {children}
    <label>探索予算<select aria-label="Search depth" value={depth} onChange={event => onDepth(event.target.value === "deep" ? "deep" : "standard")}>
      <option value="standard">Standard · 2.4 s</option><option value="deep">Deep · 15 s</option>
    </select></label>
    {strategy === "multi-objective" && <label>追加ターンの上限<select aria-label="Extra-turn allowance"
      value={extra ?? DEFAULT_EXTRA_TURNS[depth]} onChange={event => onExtra(Number(event.target.value))}>
      {[0, 1, 2, 3, 4].map(value => <option key={value} value={value}>+{value}</option>)}
    </select></label>}
  </details>;
}
