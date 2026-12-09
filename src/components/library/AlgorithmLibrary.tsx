"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent } from "react";
import {
  deleteAlgorithm, editAlgorithm, exportLibrary, importLibrary, LEARNING_STATUSES,
  LIBRARY_STORAGE_KEY, loadLibrary, recordAttempt, withLibraryStorage, type LibraryStorage, type SavedAlgorithm,
} from "@/lib/algorithm-library/algorithmLibrary";
import { deleteMethod, editMethod, exportMethods, importMethods, loadMethods, METHOD_LIBRARY_KEY, METHOD_LIBRARY_SCHEMA,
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
  ["all", "All stages"], ["f2l", "F2L"], ["oll", "OLL"], ["pll", "PLL"],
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
  const [entries, setEntries] = useState<SavedAlgorithm[] | null>(null);
  const [methods, setMethods] = useState<MethodAlgorithm[]>([]);
  const [methodFilter, setMethodFilter] = useState("all");
  const [methodReadError, setMethodReadError] = useState(false);
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState<Sort>("Recent first");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<{ id: string; view: "detail" | "practice" } | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean } | null>(null);
  const [readError, setReadError] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    function refresh() {
      try {
        setEntries(loadLibrary(window.localStorage));
        setReadError(false);
      } catch {
        setReadError(true);
      }
    }
    function refreshMethods() {
      try { setMethods(loadMethods(window.localStorage)); setMethodReadError(false); }
      catch { setMethodReadError(true); }
    }
    function onStorage(event: StorageEvent) {
      if (event.key === LIBRARY_STORAGE_KEY || event.key === null) refresh();
      if (event.key === METHOD_LIBRARY_KEY || event.key === null) refreshMethods();
    }
    refresh();
    refreshMethods();
    function readLink() {
      const fragment = window.location.hash.slice(1);
      if (!fragment) { setSelection(null); return; }
      const practice = fragment.startsWith("practice:");
      setSelection({ id: practice ? fragment.slice("practice:".length) : fragment, view: practice ? "practice" : "detail" });
    }
    readLink();
    window.addEventListener("storage", onStorage);
    window.addEventListener("hashchange", readLink);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("hashchange", readLink);
    };
  }, []);

  async function apply(operation: (storage: LibraryStorage) => SavedAlgorithm[], message: string): Promise<boolean> {
    try {
      setEntries(await withLibraryStorage(operation));
      setFeedback({ text: message });
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  async function applyMethod(operation: (storage: LibraryStorage) => MethodAlgorithm[], message: string): Promise<boolean> {
    try {
      setMethods(await withLibraryStorage(operation, METHOD_LIBRARY_KEY));
      setFeedback({ text: message });
      return true;
    } catch (error) {
      showError(error);
      return false;
    }
  }

  function showError(error: unknown) {
    setFeedback({ error: true, text: error instanceof Error ? error.message : "The operation could not be completed." });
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
      setFeedback({ text: "Algorithm copied." });
    } catch {
      showError(new Error("Could not copy automatically. Select the notation to copy it manually."));
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setImporting(true);
    try {
      const json = await file.text();
      const backup = JSON.parse(json);
      if (backup?.schemaId === METHOD_LIBRARY_SCHEMA) {
        const { entries, added, skipped } = await withLibraryStorage(storage => importMethods(storage, backup), METHOD_LIBRARY_KEY);
        setMethods(entries);
        setFeedback({ text: `Imported ${added}. Kept local progress for ${skipped} matching entries.` });
        return;
      }
      const { entries: merged, added, skipped, reassigned } = await withLibraryStorage(storage => importLibrary(storage, json));
      setEntries(merged);
      setFeedback({
        text: [
          `Imported ${added}.`,
          skipped > 0 && `Skipped ${skipped} matching entries and kept their local notes and progress.`,
          reassigned > 0 && `Assigned new IDs to ${reassigned} entries with conflicting IDs.`,
        ].filter(Boolean).join(" "),
      });
    } catch (error) {
      showError(error);
    } finally {
      setImporting(false);
    }
  }

  function download(research?: "v1" | "v2" | "v2.1" | "methods") {
    try {
      const data = research === "methods" ? exportMethods(loadMethods(window.localStorage)) : research === "v2.1" ? exportResearch21(loadResearch21(window.localStorage)) :
        research === "v2" ? exportResearchV2(loadResearchV2(window.localStorage)) :
        research === "v1" ? exportResearchObservations(loadResearchObservations(window.localStorage)) :
        exportLibrary(loadLibrary(window.localStorage));
      const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = research === "methods" ? "aes-method-algorithm-library-v1.json" : research ? `aes-execution-research-${research}.json` : "aes-algorithm-library-v1.json";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      showError(error);
    }
  }

  const allEntries = [...(entries ?? []), ...methods];
  const selected = allEntries.find(entry => entryKey(entry) === selection?.id);
  const stageFilters = FILTERS.filter(([id]) => id === "all" || methodFilter === "all" ||
    (methodFilter === "cfop" ? ["f2l", "oll", "pll"].includes(id) : GOALS.some(goal => goal.method === methodFilter && goal.id === id)));
  const practicing = selected && selection?.view === "practice";
  const needle = query.trim().toLowerCase();
  const visible = allEntries.filter(entry =>
    (methodFilter === "all" || methodFilter === methodOf(entry)) &&
    (filter === "all" || filter === stageOf(entry)) &&
    [entry.name, entry.notes, entry.algorithm].some(value => value.toLowerCase().includes(needle))
  ).sort((a, b) => compare(a, b, sort));

  return <div className="algorithm-library" lang="en">
    <header className="library-heading">
      <div>
        <h1>Algorithm Library</h1>
        <p className="library-muted" lang="ja">手順と練習履歴はこのブラウザー内に保存されます。アカウントは不要です。</p>
        <p className="library-muted" lang="ja">ブラウザーのデータを消す前に、バックアップを書き出してください。アカウントで管理する
          {" "}<Link href="/saved" lang="en">Saved analyses</Link> と <Link href="/logs" lang="en">Procedure logs</Link> は別の場所にあります。</p>
      </div>
      {!practicing && <Link href="/solver">Discover algorithms in Solver</Link>}
    </header>

    {feedback && <p className={feedback.error ? "library-error" : "library-message"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    {methodReadError && <p className="library-error" role="alert">Could not read the method library from browser storage.</p>}
    {readError ? <p className="library-error" role="alert">Could not read the library from browser storage.</p>
    : entries === null ? <p role="status">Loading library…</p>
    : practicing ? <AlgorithmPractice
      key={entryKey(selected)}
      entry={selected}
      onBack={close}
      onRecord={(success, elapsed) => "goal" in selected
        ? applyMethod(storage => recordMethodAttempt(storage, selected.id, success, elapsed), "Attempt saved.")
        : apply(storage => recordAttempt(storage, selected.id, success, elapsed), "Attempt saved.")}
    />
    : <div className={selected ? "library-columns" : undefined}>
      <section className="library-panel" aria-labelledby="saved-algorithms">
        <div className="library-heading">
          <h2 id="saved-algorithms">Saved algorithms <span className="library-muted">({allEntries.length})</span></h2>
        </div>
        <div className="library-utilities">
          <details>
            <summary lang="ja">バックアップと復元</summary>
            <p className="library-muted" lang="ja">CFOP と Roux・ZZ のファイルを個別に書き出します。読み込み時に重複した手順の練習履歴は保持されます。</p>
            <div className="library-actions">
              <button type="button" aria-label="Export JSON" onClick={() => download()}>Export CFOP backup</button>
              <button type="button" aria-label="Export method JSON" onClick={() => download("methods")}>Export Roux / ZZ backup</button>
              <label className="library-import">Import JSON <input type="file" accept=".json,application/json" onChange={importFile} disabled={importing} /></label>
            </div>
          </details>
          <details>
            <summary lang="ja">研究データの書き出し</summary>
            <div className="library-actions">
              <button type="button" onClick={() => download("v1")}>Export research JSON</button>
              <button type="button" onClick={() => download("v2")}>Export v2 research JSON</button>
              <button type="button" onClick={() => download("v2.1")}>Export v2.1 research JSON</button>
            </div>
          </details>
        </div>
        <div className="library-filters">
          <label>Search<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name, notes, or moves" /></label>
          <label>Method<select value={methodFilter} onChange={event => { setMethodFilter(event.target.value); setFilter("all"); }}>
            <option value="all">All methods</option><option value="cfop">CFOP</option><option value="roux">Roux</option><option value="zz">ZZ</option>
          </select></label>
          <label>Stage<select value={filter} onChange={event => setFilter(event.target.value)}>
            {stageFilters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Sort by<select value={sort} onChange={event => setSort(SORTS.find(value => value === event.target.value) ?? "Recent first")}>
            {SORTS.map(value => <option key={value}>{value}</option>)}
          </select></label>
        </div>
        {selection && !selected && <p role="status">This algorithm is no longer in the library.</p>}
        {visible?.length ? <ul className="library-list">
          {visible.map(entry => <li key={entryKey(entry)} data-selected={selection?.id === entryKey(entry)}>
            <div className="library-row-title">
              <h3>{entry.name}</h3><span className="library-status">{entry.progress.status}</span>
            </div>
            <p className="library-muted">{methodOf(entry).toUpperCase()} · {stageLabel(entry)}{entry.slot && ` · ${entry.slot} slot`} · {entry.moveCount} actions</p>
            <code className="library-notation">{entry.algorithm}</code>
            {entry.notes && <p className="library-notes">{entry.notes}</p>}
            <PracticeStats progress={entry.progress} full />
            <div className="library-actions">
              <button type="button" onClick={() => open(entryKey(entry), "detail")}>Open playback</button>
              <button type="button" onClick={() => open(entryKey(entry), "practice")}>Start practice</button>
              <button type="button" onClick={() => void copy(entry)}>Copy</button>
              <button type="button" className="library-delete" onClick={async () => {
                if (window.confirm(`Delete “${entry.name}” and its practice history?`)) {
                  const deleted = "goal" in entry
                    ? await applyMethod(storage => deleteMethod(storage, entry.id), "Algorithm deleted.")
                    : await apply(storage => deleteAlgorithm(storage, entry.id), "Algorithm deleted.");
                  if (deleted) setSelection(current => current?.id === entryKey(entry) ? null : current);
                }
              }}>Delete</button>
            </div>
          </li>)}
        </ul> : <p className="library-empty">{allEntries.length ? "No algorithms match your filters." : "Save a candidate from Solver or import a backup to get started."}</p>}
      </section>
      {selected && <AlgorithmDetail
        key={entryKey(selected)}
        entry={selected}
        onBack={close}
        onPractice={() => open(entryKey(selected), "practice")}
        onSave={(name, notes, status) => "goal" in selected
          ? applyMethod(storage => editMethod(storage, selected.id, name, notes, status), "Changes saved.")
          : apply(storage => editAlgorithm(storage, selected.id, name, notes, status), "Changes saved.")}
      />}
    </div>}
  </div>;
}
