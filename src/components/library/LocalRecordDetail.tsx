"use client";

import { useMemo, useState, type FormEvent } from "react";
import { CandidatePlayback } from "@/app/solver/CompletePlayback";
import { buildCandidate } from "@/app/solver/cfop-playback";
import { Text } from "@/components/i18n/Locale";
import { VerifiedPlayback } from "@/components/playback/VerifiedPlayback";
import { EvaluationResultPanel } from "@/components/results/EvaluationResultPanel";
import { applyMove } from "@/lib/cube/moves";
import type { LocalMetadata, LocalRecord } from "@/lib/local-library/records";
import { setRecordMetadata } from "@/lib/local-library/storage";
import { parseEvaluateResponseV1 } from "@/lib/ui/evaluateCube";

import { DemandDetails } from "@/app/solver/substep-results";
import { analyzeSubstep } from "@/lib/cfop-solver/substep-analysis";
import { replayExecution } from "@/lib/cfop-solver/substep-frame";
import { MethodExecutionTrace } from "@/components/experimental-execution/MethodExecution";
import { fixedFrame } from "@/lib/goal-search/physical";

export function RecordMetadata({ id, name, notes, metadata, onlyTags }: { id: string; name: string; notes?: string; metadata?: LocalMetadata; onlyTags?: boolean }) {
  const [status, setStatus] = useState<"saved" | "error">();
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await setRecordMetadata(id, {
        name: onlyTags ? undefined : String(data.get("name")), notes: onlyTags ? "" : String(data.get("notes")),
        tags: String(data.get("tags")).split(",").map(tag => tag.trim()).filter(Boolean),
        favorite: data.get("favorite") !== null, model: metadata?.model,
      });
      setStatus("saved");
    } catch { setStatus("error"); }
  }
  return <form className="library-edit local-metadata" onSubmit={save}>
    {!onlyTags && <><label><Text id="ui.name" /><input name="name" required maxLength={200} defaultValue={metadata?.name ?? name} /></label>
    <label><Text id="ui.notes" /><textarea name="notes" maxLength={4000} defaultValue={metadata?.notes ?? notes ?? ""} /></label></>}
    <label><Text id="local.tags" /><input name="tags" maxLength={820} defaultValue={metadata?.tags.join(", ") ?? ""} /></label>
    <label className="library-checkbox"><input name="favorite" type="checkbox" defaultChecked={metadata?.favorite} /> <Text id="local.favorite" /></label>
    <button type="submit"><Text id="ui.saveChanges" /></button>
    {status === "saved" && <p role="status"><Text id="local.saved" /></p>}
    {status === "error" && <p role="alert"><Text id="local.storageError" /></p>}
  </form>;
}

export function LocalRecordDetail({ record, metadata, onBack }: { record: LocalRecord; metadata?: LocalMetadata; onBack(): void }) {
  const [position, seek] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const presentation = useMemo(() => {
    if (record.kind === "analysis") return {kind: "analysis" as const, result: parseEvaluateResponseV1(record.document, true)};
    if (record.kind === "segment") return {kind:"segment" as const, ...replayExecution(record.facelets, record.moves)};
    if (record.cfop || record.moves.length === 0) return {kind: "segmented" as const, candidate: buildCandidate(record.facelets, record.goal, record.cfop)};
    const states = [record.facelets];
    for (const move of record.moves) states.push(applyMove(states.at(-1)!, move));
    return {kind:"solution" as const, moves:record.moves, states};
  }, [record]);
  return <section className="library-panel local-library-detail">
    <div className="library-heading">
      <h2>{metadata?.name ?? record.name}</h2>
      <button type="button" onClick={onBack}><Text id="common.close" /></button>
    </div>
    <p><Text id={record.origin === "account-copy" ? "local.accountCopy" :
      record.origin === "server-compatibility" ? "local.serverCopy" : "local.archive"} /></p>
    <RecordMetadata id={record.id} metadata={metadata} name={record.name} />
    {presentation.kind === "analysis" ? <EvaluationResultPanel localRecord facelets={record.facelets}
      snapshot={{id:record.id, createdAt:record.createdAt, cfop:record.kind === "analysis" ? record.cfop : undefined}}
      result={presentation.result} traceExpanded={expanded} tracePage={page} selectedTraceRecordId={selected}
      onTraceExpandedChange={setExpanded} onTracePageChange={setPage} onSelectTraceRecord={setSelected} />
      : presentation.kind === "segment" ? record.kind === "segment" && <>
        <h3>Segment practice · {record.phase.toUpperCase()} {record.slot}</h3>
        <code>{record.moves.join(" ")}</code>
        <p>CFOP · {record.start + 1}–{record.end} · {record.frame} · {record.profile === "legacy" ? "Legacy" : record.profile.model}</p>
        <VerifiedPlayback position={position} seek={seek} states={presentation.playback} moves={presentation.moves} fixedFrame />
        <h3>Isolated · <Text id="solve.trace" /></h3>
        <p><Text id="solve.analysisNote" /></p>
        {record.profile === "legacy" ? <DemandDetails candidate={record} analysis={analyzeSubstep(record.moves)} />
          : <MethodExecutionTrace replay={presentation} frame={fixedFrame("D","F")} position={position} profile={record.profile} />}
      </> : presentation.kind === "segmented" ? record.kind === "solution" &&
        <CandidatePlayback candidate={presentation.candidate} goal={record.goal} saved />
      : <VerifiedPlayback position={position} seek={seek} states={presentation.states} moves={presentation.moves} />}
  </section>;
}
