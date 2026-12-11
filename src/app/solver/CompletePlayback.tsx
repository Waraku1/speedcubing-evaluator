"use client";

import { useState } from "react";
import { useLocale } from "@/components/i18n/Locale";
import { LocalSave } from "@/components/library/LocalSave";
import { newSolutionRecord } from "@/lib/local-library/records";
import { VerifiedPlayback } from "@/components/playback/VerifiedPlayback";
import { CaseDetail, caseName } from "./CaseDetail";
import { sortCandidates, type CandidateOrder, type CompleteCandidate, type WorkbenchGoal, type WorkbenchResult } from "./cfop-playback";

export function CandidatePlayback({ candidate, goal, saved }: { candidate: CompleteCandidate; goal: WorkbenchGoal; saved?: boolean }) {
  const [position, seek] = useState(0);
  const [jumpedTo, setJumpedTo] = useState<number>();
  const [segment, setSegment] = useState<{ start: number; end: number; playing: boolean }>();
  const { t } = useLocale();
  function start(index: number, end?: number) {
    seek(index);
    setJumpedTo(index);
    setSegment(end === undefined ? { start: 0, end: candidate.moves.length, playing: false } : { start: index, end, playing: true });
  }
  const atSelectedStart = jumpedTo === position && candidate.segments.some(item => item.start === position && item.end > position);
  return <>
    <section className="solver-panel" aria-label={t("playback.title")}>
      <div className="panel-heading"><h2>{t("playback.title")}</h2><p>{t("solve.goal", { goal: goal.toUpperCase() })}</p></div>
      <VerifiedPlayback states={candidate.playback} moves={candidate.moves} position={position} seek={seek} segment={segment} />
      {!saved && <LocalSave label="local.saveCandidate" create={() => newSolutionRecord(candidate.initialState, goal,
        candidate.moves, `CFOP · ${goal.toUpperCase()} · ${candidate.htm} HTM`, "browser", candidate.source)} />}
    </section>
    <section className="solver-panel">
      <div className="panel-heading"><h2>{t("solve.timeline")}</h2></div>
      <ol className="cfop-segments">
        {candidate.segments.map((row, index) => {
          const current = row.start < row.end && (atSelectedStart ? position === row.start : position > row.start && position <= row.end);
          return <li key={index} aria-current={current ? "step" : undefined} data-start={row.start} data-end={row.end} data-testid="cfop-segment">
            <div className="segment-header">
              <strong>{row.phase.toUpperCase()} {row.slot}</strong>
              <span>{row.moves.length ? t("solve.range", { first: row.start + 1, last: row.end }) : t("solve.noMoves")}</span>
              <span>{row.htm} HTM · {row.qtm} QTM</span>
            </div>
            {row.moves.length > 0 && <>
              <code className="all-moves">{row.moves.join(" ")}</code>
              <div className="playback-toolbar">
                <button type="button" onClick={() => start(row.start)}>{t("solve.jump")}</button>
                <button type="button" onClick={() => start(row.start, row.end)}>{t("solve.segment")}</button>
              </div>
            </>}
            {row.classification && <CaseDetail state={row.stateBefore} classification={row.classification} />}
            {row.intermediate && <button type="button" onClick={() => start(row.intermediate!.index)}>
              {t("solve.intermediate", { index: row.intermediate.index, case: caseName(row.intermediate.classification, t) })}</button>}
            {row.technique && <p>{t("solve.techniqueTitle")} · {row.technique.endsWith("-weighted-fallback") && <>{t("solve.weightedFallback")} · </>}<code>{row.technique}</code></p>}
            {row.sourceIds.length > 0 && <p>{t("solve.sourceIds")} · <code>{row.sourceIds.join(", ")}</code></p>}
          </li>;
        })}
      </ol>
    </section>
    <section className="solver-panel">
      <div className="panel-heading"><h2>{t("solve.groupMoves")}</h2></div>
      <code className="all-moves" data-testid="moves-display">{candidate.id || t("solve.noMoves")}</code>
    </section>
  </>;
}

export function CompletePlayback({ result }: { result: WorkbenchResult }) {
  const [order, setOrder] = useState<CandidateOrder>("preferred");
  const [selected, setSelected] = useState<string>();
  const { t } = useLocale();
  const candidate = result.candidates.find(row => row.id === selected) ?? result.candidates[0];
  return <div data-testid="solve-result">
    <section className="solver-panel">
      <div className="panel-heading"><h2>{t("solve.candidates")} · {result.candidates.length}</h2>
        {result.mode === "complete" && <p>{t("solve.preferredNote")}</p>}</div>
      {result.pending && <p role="status">{t("local.findingAlternatives")}</p>}
      {result.cancelled && <p role="status">{t("copy.status.cancelled")}</p>}
      {result.fallback && <p role="status">{t("local.saveFailure")}</p>}
      {result.candidates.length > 1 && <label>{t("solve.rank")} <select value={order} onChange={event => {
        const next = event.target.value;
        if (next === "preferred" || next === "generation" || next === "qtm") setOrder(next);
      }}>
        <option value="preferred">{t("solve.preferred")}</option><option value="generation">{t("solve.generation")}</option>
        <option value="qtm">{t("solve.qtm")}</option>
      </select></label>}
      <ul className="complete-candidates">
        {sortCandidates(result.candidates, order).map(row => <li key={row.id}>
          <button type="button" aria-pressed={candidate === row} onClick={() => setSelected(row.id)} data-testid="complete-candidate">
            <strong>{t("solve.candidate", {n: row.ordinal})} · {row.htm} HTM · {row.qtm} QTM</strong>
            {result.mode === "complete" && !result.pending && !result.cancelled && row === result.candidates[0] && <span>{t("solve.preferred")}</span>}
            <span>{t(`solve.strategy.${row.strategy}`)} · {t("solve.verified")}</span>
            <span>Cross {row.phaseLengths.cross} · F2L {row.phaseLengths.f2l} · OLL {row.phaseLengths.oll} · PLL {row.phaseLengths.pll}</span>
            {row.solvedOrder.length > 0 && <span>F2L · {row.solvedOrder.join(" → ")}</span>}
            <span>{row.segments.filter(segment => segment.classification && segment.phase !== "f2l")
              .map(segment => caseName(segment.classification!, t)).join(" · ")}</span>
            <code>{row.id || t("solve.noMoves")}</code>
          </button>
        </li>)}
      </ul>
    </section>
    <div onFocusCapture={() => setSelected(candidate.id)} onPointerDownCapture={() => setSelected(candidate.id)}>
      <CandidatePlayback key={candidate.id} candidate={candidate} goal={result.goal} />
    </div>
  </div>;
}
