"use client";
import { Text, useLocale } from "@/components/i18n/Locale";

import Link from "next/link";
import { QuickGuide } from "@/components/help/QuickGuide";
import { clearSearchHistory, deleteLocalRecord, exportLocalLibrary, importLocalLibrary, readLocalLibrary,
  setSearchHistory, subscribeLibrary, withIndexedLibraryStorage } from "@/lib/local-library/storage";
import { LocalRecordDetail, RecordMetadata } from "./LocalRecordDetail";
import { useEffect, useState, type ChangeEvent } from "react";
import {
  deleteAlgorithm, editAlgorithm, exportLibrary, importLibrary, LEARNING_STATUSES,
  recordAttempt, type LibraryStorage, type SavedAlgorithm,
} from "@/lib/algorithm-library/algorithmLibrary";
import { deleteMethod, editMethod, exportMethods, importMethods, METHOD_LIBRARY_SCHEMA,
  recordMethodAttempt, stageLabel, type LibraryAlgorithm, type MethodAlgorithm } from "@/lib/algorithm-library/methodLibrary";
import { GOALS } from "@/lib/goal-search/registry";
import { exportResearch21, loadResearch21 } from "@/lib/experimental-execution/v2_1/research";
import { exportResearchV2, loadResearchV2 } from "@/lib/experimental-execution/v2/research";
import { exportResearchObservations, loadResearchObservations } from "@/lib/experimental-execution/research";
import { AlgorithmDetail, AlgorithmPractice, PracticeStats } from "./AlgorithmDetail";
import "./library.css";

const SORTS = ["Recent first", "Fewest actions", "Name", "Learning status"] as const;
type Sort = (typeof SORTS)[number];
const FILTERS = [
  ["all", "All stages"], ["cross", "Cross"], ["f2l", "F2L"], ["oll", "OLL"], ["pll", "PLL"],
  ...GOALS.map(goal => [goal.id, goal.label] as const),
] as const;

function methodOf(entry: LibraryAlgorithm) { return "goal" in entry ? entry.goal.method : "cfop"; }
function entryKey(entry: LibraryAlgorithm) { return "goal" in entry ? `method:${entry.id}` : entry.id; }
function stageOf(entry: LibraryAlgorithm) { return "goal" in entry ? entry.goal.id : entry.stage; }

function compare(a: LibraryAlgorithm, b: LibraryAlgorithm, sort: Sort): number {
  const recent = b.updatedAt.localeCompare(a.updatedAt);
  if (sort === "Fewest actions") return a.moveCount - b.moveCount || recent;
  if (sort === "Name") return a.name.localeCompare(b.name) || recent;
  if (sort === "Learning status") {
    return LEARNING_STATUSES.indexOf(a.progress.status) - LEARNING_STATUSES.indexOf(b.progress.status) || recent;
  }
  return recent;
}

export function AlgorithmLibrary() {
  const { t: localize } = useLocale();
  const [entries, setEntries] = useState<SavedAlgorithm[] | null>(null);
  const [methods, setMethods] = useState<MethodAlgorithm[]>([]);
  const [methodFilter, setMethodFilter] = useState("all");
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof readLocalLibrary>>>();
  const [typeFilter, setTypeFilter] = useState("all");
  const [tag, setTag] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<Sort>("Recent first");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<{ id: string; view: "detail" | "practice" } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [readError, setReadError] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    let active = true;
    let read = 0;
    function refresh() {
      const request = ++read;
      void readLocalLibrary().then((data) => {
        if (!active || request !== read) return;
        setEntries(data.algorithms);
        setMethods(data.methods);
        setSnapshot(data);
        setReadError(false);
      }, () => { if (active && request === read) setReadError(true); });
    }
    refresh();
    const unsubscribe = subscribeLibrary(refresh);
    function readLink() {
      const fragment = window.location.hash.slice(1);
      if (!fragment) { setSelection(null); return; }
      const practice = fragment.startsWith("practice:");
      setSelection({ id: practice ? fragment.slice("practice:".length) : fragment, view: practice ? "practice" : "detail" });
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => {
      active = false; unsubscribe();
      window.removeEventListener("hashchange", readLink);
    };
  }, []);

  async function apply(operation: (storage: LibraryStorage) => SavedAlgorithm[], message: string): Promise<boolean> {
    try {
      setEntries(await withIndexedLibraryStorage(operation));
      setFeedback({ text: message });
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  async function applyMethod(operation: (storage: LibraryStorage) => MethodAlgorithm[], message: string): Promise<boolean> {
    try {
      setMethods(await withIndexedLibraryStorage(operation));
      setFeedback({ text: message });
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  function showError(error: unknown) {
    setFeedback({ error: true, text: error instanceof Error && error.message === "COPY" ? localize("product.copyFailed") : localize("archive.failed") });
  }

  function open(id: string, view: "detail" | "practice") {
    setFeedback(null);
    setSelection({ id, view });
  }

  function close() {
    setSelection(null);
    setFeedback(null);
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  async function copy(entry: LibraryAlgorithm) {
    try {
      await navigator.clipboard.writeText(entry.algorithm);
      setFeedback({ text: localize("product.copyOk") });
    } catch {
      showError(new Error("COPY"));
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setImporting(true);
    try {
      if (file.size > 32 * 1024 * 1024) throw new Error("Backup exceeds the 32 MiB restore limit.");
      const json = await file.text();
      const backup = JSON.parse(json);
      if (backup?.schemaId === "AES_LOCAL_LIBRARY") {
        const { added, skipped } = await importLocalLibrary(backup);
        setFeedback({text: localize("local.restoreNotice", { added, skipped })});
        return;
      }
      if (backup?.schemaId === METHOD_LIBRARY_SCHEMA) {
        const { entries, added, skipped } = await withIndexedLibraryStorage(storage => importMethods(storage, backup));
        setMethods(entries);
        setFeedback({ text: localize("local.restoreNotice",{added,skipped}) });
        return;
      }
      const { entries: merged, added, skipped, reassigned } = await withIndexedLibraryStorage(storage => importLibrary(storage, json));
      setEntries(merged);
      setFeedback({
        text: [
          localize("local.restoreNotice",{added,skipped}),
          reassigned > 0 && localize("archive.reassigned",{count:reassigned}),
        ].filter(Boolean).join(" "),
      });
    } catch (error) {
      showError(error);
    } finally {
      setImporting(false);
    }
  }

  async function download(research?: "v1" | "v2" | "v2.1" | "methods" | "local") {
    try {
      const data = research === "local" ? await exportLocalLibrary() : research === "methods" ? exportMethods(methods) : research === "v2.1" ? exportResearch21(loadResearch21(window.localStorage)) :
        research === "v2" ? exportResearchV2(loadResearchV2(window.localStorage)) :
        research === "v1" ? exportResearchObservations(loadResearchObservations(window.localStorage)) :
        exportLibrary(entries ?? []);
      const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = research === "local" ? "aes-local-library-v1.json" : research === "methods" ? "aes-method-algorithm-library-v1.json" : research ? `aes-execution-research-${research}.json` : "aes-algorithm-library-v1.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      showError(error);
    }
  }

  const allEntries = [...(entries ?? []), ...methods];
  const selected = allEntries.find(entry => entryKey(entry) === selection?.id);
  const selectedRecord = snapshot?.records.find(record => record.id === selection?.id);
  const metadata = snapshot?.metadata ?? {};
  const tags = [...new Set(Object.values(metadata).flatMap(item => item.tags))].sort();
  const stageFilters = FILTERS.filter(([id]) => id === "all" || methodFilter === "all" ||
    (methodFilter === "cfop" ? ["cross", "f2l", "oll", "pll"].includes(id) : GOALS.some(goal => goal.method === methodFilter && goal.id === id)));
  const practicing = selected && selection?.view === "practice";
  const needle = query.trim().toLowerCase();
  const visible = allEntries.filter(entry =>
    (methodFilter === "all" || methodFilter === methodOf(entry)) &&
    (filter === "all" || filter === stageOf(entry)) &&
    (!tag || metadata[entryKey(entry)]?.tags.includes(tag)) &&
    (typeFilter !== "training" || entry.progress.attempts > 0) &&
    [entry.name, entry.notes, entry.algorithm, metadata[entryKey(entry)]?.name, metadata[entryKey(entry)]?.notes]
      .some(value => value?.toLowerCase().includes(needle))
  ).sort((a, b) => Number(Boolean(metadata[entryKey(b)]?.favorite)) - Number(Boolean(metadata[entryKey(a)]?.favorite)) || compare(a, b, sort));

  const visibleRecords = (snapshot?.records ?? []).filter(record =>
    (typeFilter === "all" || record.kind === typeFilter) &&
    (methodFilter === "all" || methodFilter === "cfop" && record.kind !== "analysis" && record.cfop ||
      methodFilter === "evaluate" && (record.kind === "analysis" || !record.cfop && record.origin !== "account-copy")) &&
    (filter === "all" || record.kind !== "analysis" && (record.kind === "segment" ? record.phase : record.goal) === filter) &&
    (!tag || metadata[record.id]?.tags.includes(tag)) &&
    [record.name, metadata[record.id]?.name, metadata[record.id]?.notes, record.kind !== "analysis" ? record.moves.join(" ") : ""]
      .some(value => value?.toLowerCase().includes(needle))
  ).sort((a,b) => Number(Boolean(metadata[b.id]?.favorite)) - Number(Boolean(metadata[a.id]?.favorite)) || b.createdAt.localeCompare(a.createdAt));
  const visibleAlgorithms = typeFilter === "all" || typeFilter === "algorithms" || typeFilter === "training" ? visible : [];
  const visibleHistory = !tag && !needle && (typeFilter === "all" || typeFilter === "history") ? (snapshot?.history ?? [])
    .filter(item => (methodFilter === "all" || methodFilter === item.method) && (filter === "all" || filter === item.stage)) : [];

  async function updateHistory(apply: () => Promise<unknown>) {
    try { await apply(); }
    catch (cause) { showError(cause); }
  }

  return <div className="algorithm-library">
    <header className="library-heading">
      <div>
        <h1><Text id="ui.library" /></h1>
        <p className="library-muted"><Text id="release.libraryIntro" /></p>
        <QuickGuide topic="library" />
      </div>
      {!practicing && <Link href="/solver"><Text id="ui.discover" /></Link>}
    </header>

    {!practicing && <details className="library-panel library-cloud">
      <summary><Text id="release.cloudRecords" /></summary>
      <p><Text id="release.cloudNote" /></p>
      <nav aria-label={localize("release.cloudRecords")} className="library-actions">
        <Link href="/saved" prefetch={false}><Text id="ui.savedAnalyses" /></Link>
        <Link href="/logs" prefetch={false}><Text id="ui.procedureLogs" /></Link>
      </nav>
    </details>}
    {feedback && <p className={feedback.error ? "library-error" : "library-message"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    {readError ? <p className="library-error" role="alert"><Text id="ui.libraryStorageError" /></p>
    : entries === null ? <p role="status"><Text id="ui.libraryLoading" /></p>
    : practicing ? <AlgorithmPractice
      key={entryKey(selected)}
      entry={selected}
      onBack={close}
      onRecord={(success, elapsed) => "goal" in selected
        ? applyMethod(storage => recordMethodAttempt(storage, selected.id, success, elapsed), localize("archive.attempt"))
        : apply(storage => recordAttempt(storage, selected.id, success, elapsed), localize("archive.attempt"))}
    />
    : <div className={selected || selectedRecord ? "library-columns" : undefined}>
      <section className="library-panel" aria-labelledby="saved-algorithms">
        <div className="library-heading">
          <h2 id="saved-algorithms"><Text id="local.archive" />{" "}<span className="library-muted">({allEntries.length + (snapshot?.records.length ?? 0)})</span></h2>
        </div>
        <div className="library-utilities">
          <details>
            <summary><Text id="ui.backupRestore" /></summary>
            <p className="library-muted"><Text id="local.backupPolicy" /></p>
            <div className="library-actions">
              <button type="button" onClick={() => void download("local")}><Text id="local.backup" /></button>
              <button type="button" aria-label={localize("ui.exportJson")} onClick={() => download()}><Text id="ui.exportCfop" /></button>
              <button type="button" aria-label={localize("ui.exportMethod")} onClick={() => download("methods")}><Text id="ui.exportRouxZz" /></button>
              <label className="library-import"><Text id="ui.importJson" />{" "}<input type="file" accept=".json,application/json" onChange={importFile} disabled={importing} /></label>
            </div>
          </details>
          <details>
            <summary><Text id="ui.researchExport" /></summary>
            <div className="library-actions">
              <button type="button" onClick={() => download("v1")}><Text id="ui.exportResearch" /></button>
              <button type="button" onClick={() => download("v2")}><Text id="ui.exportV2" /></button>
              <button type="button" onClick={() => download("v2.1")}><Text id="ui.exportV21" /></button>
            </div>
          </details>
        </div>
        <details className="library-utilities">
          <summary><Text id="local.searches" /></summary>
          <p><Text id="local.historyNote" /></p>
          <label className="library-checkbox"><input type="checkbox" checked={snapshot?.historyEnabled ?? false}
            onChange={event => void updateHistory(() => setSearchHistory(event.target.checked))} /> <Text id="local.enableHistory" /></label>
          <button type="button" disabled={!snapshot?.history.length} onClick={() => void updateHistory(clearSearchHistory)}><Text id="local.clearHistory" /></button>
        </details>
        <div className="library-filters">
          <label><Text id="local.type" /><select value={typeFilter} onChange={event => setTypeFilter(event.target.value)}>
            <option value="all"><Text id="local.typeAll" /></option>
            <option value="algorithms"><Text id="local.algorithms" /></option>
            <option value="segment">CFOP Segments</option>
            <option value="solution"><Text id="local.solutions" /></option>
            <option value="analysis"><Text id="local.analyses" /></option>
            <option value="training"><Text id="local.training" /></option>
            <option value="history"><Text id="local.searches" /></option>
          </select></label>
          <label><Text id="local.tags" /><select value={tag} onChange={event => setTag(event.target.value)}>
            <option value=""><Text id="local.allTags" /></option>{tags.map(item => <option key={item}>{item}</option>)}
          </select></label>
          <label><Text id="ui.searchLabel" /><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={localize("ui.librarySearchHint")} /></label>
          <label><Text id="ui.methodAria" /><select value={methodFilter} onChange={event => { setMethodFilter(event.target.value); setFilter("all"); }}>
            <option value="all"><Text id="ui.allMethods" /></option><option value="cfop">CFOP</option><option value="roux">Roux</option><option value="zz">ZZ</option><option value="evaluate">Evaluate</option>
          </select></label>
          <label><Text id="ui.stageAria" /><select value={filter} onChange={event => setFilter(event.target.value)}>
            {stageFilters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label><Text id="ui.sortBy" /><select value={sort} onChange={event => setSort(SORTS.find(value => value === event.target.value) ?? "Recent first")}>
            {SORTS.map(value => <option key={value}>{value}</option>)}
          </select></label>
        </div>
        {selection && !selected && !selectedRecord && <p role="status"><Text id="ui.algorithmRemoved" /></p>}
        {visibleAlgorithms.length > 0 || visibleRecords.length > 0 || visibleHistory.length > 0 ? <ul className="library-list">
          {visibleAlgorithms.map(entry => <li key={entryKey(entry)} data-selected={selection?.id === entryKey(entry)}>
            <div className="library-row-title">
              <h3>{metadata[entryKey(entry)]?.name ?? entry.name}</h3><span className="library-status">{entry.progress.status}</span>
            </div>
            <p className="library-muted">{methodOf(entry).toUpperCase()} · {stageLabel(entry)}{entry.slot && ` · ${entry.slot} slot`} · {entry.moveCount}{" "}<Text id="ui.totalActions" /></p>
            <code className="library-notation">{entry.algorithm}</code>
            {(metadata[entryKey(entry)]?.notes || entry.notes) && <p className="library-notes">{metadata[entryKey(entry)]?.notes || entry.notes}</p>}
            {metadata[entryKey(entry)]?.tags.length ? <p>{metadata[entryKey(entry)].tags.join(" · ")}</p> : null}
            <PracticeStats progress={entry.progress} full />
            <div className="library-actions">
              <button type="button" onClick={() => open(entryKey(entry), "detail")}><Text id="ui.openPlayback" /></button>
              <button type="button" onClick={() => open(entryKey(entry), "practice")}><Text id="ui.startPractice" /></button>
              <button type="button" onClick={() => void copy(entry)}><Text id="ui.copyLabel" /></button>
              <button type="button" className="library-delete" onClick={async () => {
                if (window.confirm(localize("archive.remove",{name:entry.name}))) {
                  const deleted = "goal" in entry
                    ? await applyMethod(storage => deleteMethod(storage, entry.id), localize("archive.deleted"))
                    : await apply(storage => deleteAlgorithm(storage, entry.id), localize("archive.deleted"));
                  if (deleted) setSelection(current => current?.id === entryKey(entry) ? null : current);
                }
              }}><Text id="ui.delete" /></button>
            </div>
          </li>)}
          {visibleRecords.map(record => <li key={record.id} data-selected={record.id === selection?.id}>
            <div className="library-row-title"><h3>{metadata[record.id]?.name ?? record.name}</h3>
              <span className="library-status"><Text id={record.kind === "analysis" ? "local.analyses"
                : record.kind === "segment" ? "execution.segment" : record.goal === "pll" ? "release.fullSolution" : "release.partialSolution"} /></span></div>
            {record.origin === "account-copy" && <p><Text id="local.accountCopy" /></p>}
            {record.kind === "solution" && <p>{record.goal.toUpperCase()} · {record.moves.length} HTM</p>}
            {metadata[record.id]?.tags.length ? <p>{metadata[record.id].tags.join(" · ")}</p> : null}
            <div className="library-actions">
              <button type="button" onClick={() => open(record.id, "detail")}><Text id="ui.open" /></button>
              <button type="button" className="library-delete" onClick={() => {
                if (window.confirm(localize("local.deleteConfirm"))) void updateHistory(() => deleteLocalRecord(record.id));
              }}><Text id="ui.delete" /></button>
            </div>
          </li>)}
          {visibleHistory.map(item => <li key={item.id}><h3>{item.method.toUpperCase()} · {item.stage.toUpperCase()}</h3>
            <p>{new Date(item.at).toLocaleString()} · {item.status} · {(item.elapsedMs / 1000).toFixed(2)} s</p>
            <p><Text id="local.historyCount" values={{ n: item.verifiedCount }} />{item.provenLength === undefined ? null : ` · ${localize("copy.status.length", {n: item.provenLength})}`}</p>
          </li>)}
        </ul> : <p className="library-empty">{(allEntries.length || snapshot?.records.length || snapshot?.history.length) ? <Text id="release.noMatchingRecords" /> : <Text id="ui.libraryEmpty" />}</p>}
      </section>
      {selectedRecord && <LocalRecordDetail key={selectedRecord.id} record={selectedRecord} metadata={metadata[selectedRecord.id]} onBack={close} />}
      {selected && <div>
        <details className="library-panel"><summary><Text id="local.tags" /></summary>
          <RecordMetadata onlyTags key={entryKey(selected)} id={entryKey(selected)} name={selected.name} notes={selected.notes}
            metadata={metadata[entryKey(selected)]} />
        </details>
        <AlgorithmDetail savedModel={metadata[entryKey(selected)]?.model}
        key={entryKey(selected)}
        entry={selected}
        onBack={close}
        onPractice={() => open(entryKey(selected), "practice")}
        onSave={(name, notes, status) => "goal" in selected
          ? applyMethod(storage => editMethod(storage, selected.id, name, notes, status), localize("archive.changed"))
          : apply(storage => editAlgorithm(storage, selected.id, name, notes, status), localize("archive.changed"))}
      /></div>}
    </div>}
  </div>;
}
