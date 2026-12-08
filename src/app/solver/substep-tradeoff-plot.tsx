"use client";

import { useId, useState } from "react";
import { REFERENCE_OBJECTIVES } from "@/lib/cfop-solver/substep-pareto";
import type { CandidateAnalysis, SubstepCandidate } from "@/lib/cfop-solver/substep-types";

export type CandidateRow = { candidate: SubstepCandidate; analysis: CandidateAnalysis };

export function TradeoffPlot({ rows, nondominated, selected, onSelect }: {
  rows: CandidateRow[];
  nondominated: ReadonlySet<string>;
  selected: string | null;
  onSelect: (candidate: SubstepCandidate) => void;
}) {
  const id = useId();
  const [metric, setMetric] = useState<(typeof REFERENCE_OBJECTIVES)[number]["key"]>("fingerDemand");
  const label = REFERENCE_OBJECTIVES.find(objective => objective.key === metric)!.label;
  const points = rows.flatMap(({ candidate, analysis }) =>
    analysis.status === "demand" ? [{ candidate, value: analysis.totals[metric] }] : []);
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
      <label>Reference estimate <select value={metric} onChange={event => {
        const option = REFERENCE_OBJECTIVES.find(item => item.key === event.target.value);
        if (option) setMetric(option.key);
      }}>{REFERENCE_OBJECTIVES.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
    </div>
    <svg viewBox="0 0 476 198" role="group" aria-label={`Normalized turns and ${label} estimates`}>
      <text x="8" y="14">{label} estimate</text>
      {valueTicks.map(value => <g key={value}>
        <line x1="54" x2="460" y1={y(value)} y2={y(value)} />
        <text x="49" y={y(value) + 4} textAnchor="end">{value.toFixed(2)}</text>
      </g>)}
      <path className="tradeoff-axis" d="M54 22 V154 H460" />
      {turnTicks.map(turns => <text key={turns} x={x(turns)} y="171" textAnchor="middle">{turns}</text>)}
      <text x="257" y="190" textAnchor="middle">Normalized turns</text>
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
