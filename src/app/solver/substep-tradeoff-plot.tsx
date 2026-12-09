"use client";

import { useId, useState } from "react";
import type { ComparisonPoint } from "@/lib/cfop-solver/substep-pareto";
import type { Summary21 } from "@/lib/experimental-execution/v2_1/contracts";
import type { SummaryV2 } from "@/lib/experimental-execution/v2/contracts";
import type { ExperimentalSummaryV1 } from "@/lib/experimental-execution/contracts";
import type { CandidateAnalysis, SubstepCandidate } from "@/lib/cfop-solver/substep-types";

export type CandidateRow = {
  candidate: SubstepCandidate;
  analysis: CandidateAnalysis;
  point: ComparisonPoint | null;
  execution?: ExperimentalSummaryV1;
  executionV2?: SummaryV2;
  execution21?: Summary21;
};

export function TradeoffPlot({ rows, axes, experimental, nondominated, selected, onSelect, turnLabel = "Normalized turns" }: {
  turnLabel?: string;
  rows: CandidateRow[];
  axes: readonly { key: string; label: string }[];
  experimental: boolean;
  nondominated: ReadonlySet<string>;
  selected: string | null;
  onSelect: (candidate: SubstepCandidate) => void;
}) {
  const id = useId();
  const [metric, setMetric] = useState(0);
  const label = axes[metric].label;
  const points = rows.flatMap(({ candidate, point }) =>
    point ? [{ candidate, value: point.objectives[metric + 1] }] : []);
  if (!points.length) return <p>No retained candidates have complete estimates under this model.</p>;

  const minTurn = Math.min(...points.map(({ candidate }) => candidate.turnCount));
  const maxTurn = Math.max(...points.map(({ candidate }) => candidate.turnCount));
  const minValue = Math.min(...points.map(({ value }) => value));
  const maxValue = Math.max(...points.map(({ value }) => value));
  const x = (turns: number) => maxTurn === minTurn ? 257 : 63 + (turns - minTurn) / (maxTurn - minTurn) * 388;
  const y = (value: number) => maxValue === minValue ? 86 : 144 - (value - minValue) / (maxValue - minValue) * 116;
  const turnTicks = Array.from({ length: maxTurn - minTurn + 1 }, (_, index) => minTurn + index);
  const valueTicks = minValue === maxValue ? [minValue] : [minValue, (minValue + maxValue) / 2, maxValue];
  points.sort((a, b) => Number(nondominated.has(a.candidate.algorithm)) - Number(nondominated.has(b.candidate.algorithm)));

  return <figure className="tradeoff-plot" aria-labelledby={id}>
    <div className="candidate-settings">
      <figcaption id={id}>Trade-off plot</figcaption>
      <label>{experimental ? "Execution observation" : "Reference estimate"} <select value={axes[metric].key} onChange={event => {
        const index = axes.findIndex(item => item.key === event.target.value);
        if (index >= 0) setMetric(index);
      }}>{axes.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
    </div>
    <svg viewBox="0 0 476 198" role="group" aria-label={`${turnLabel} and ${label}`}>
      <text x="8" y="14">{label}{experimental ? "" : " estimate"}</text>
      {valueTicks.map(value => <g key={value}>
        <line x1="54" x2="460" y1={y(value)} y2={y(value)} />
        <text x="49" y={y(value) + 4} textAnchor="end">{value.toFixed(2)}</text>
      </g>)}
      <path className="tradeoff-axis" d="M54 22 V154 H460" />
      {turnTicks.map(turns => <text key={turns} x={x(turns)} y="171" textAnchor="middle">{turns}</text>)}
      <text x="257" y="190" textAnchor="middle">{turnLabel}</text>
      {points.map(({ candidate, value }) => {
        const front = nondominated.has(candidate.algorithm);
        return <g key={candidate.algorithm} role="button" tabIndex={0}
          className="tradeoff-point" data-front={front} aria-pressed={selected === candidate.algorithm}
          aria-label={`${candidate.algorithm}, ${candidate.turnCount} turns, ${label} ${value.toFixed(3)}${front ? ", non-dominated in retained set" : ""}`}
          transform={`translate(${x(candidate.turnCount)} ${y(value)})`}
          onClick={() => onSelect(candidate)}
          onKeyDown={event => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelect(candidate);
            }
          }}>
          <title>{candidate.algorithm}</title>
          <circle r="9" className="tradeoff-hit" />
          {front ? <path d="M0 -5 L5 0 L0 5 L-5 0 Z" /> : <circle r="3.5" />}
        </g>;
      })}
    </svg>
    <p className="small-note">Diamonds mark candidates non-dominated in the retained set across all five objectives. Points can overlap. Use the list to select any retained candidate.</p>
  </figure>;
}
