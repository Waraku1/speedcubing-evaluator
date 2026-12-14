import {
  exportLibrary, isRecord, isTimestamp, LIBRARY_STORAGE_KEY, loadLibrary, type LibraryStorage,
} from "../algorithm-library/algorithmLibrary";
import { exportMethods, loadMethods, METHOD_LIBRARY_KEY } from "../algorithm-library/methodLibrary";
import { normalizeMetadata, parseLocalRecord, type LocalMetadata, type LocalRecord } from "./records";

export const LOCAL_LIBRARY_DATABASE = "aes-local-library";
const STORE = "library";
const SNAPSHOT = "snapshot-v1";
const EVENT = "aes:library-update";
const CHANNEL = "aes.localLibrary.v1";
const MAX_IMPORT_RECORDS = 2000;
const MAX_HISTORY = 50;

type HistoryMethod = "cfop" | "roux" | "zz" | "evaluate";
export type SearchHistoryItem = {
  id: string; at: string; method: HistoryMethod; stage: string; status: string;
  elapsedMs: number; verifiedCount: number; provenLength?: number;
};
export type LibrarySnapshot = {
  algorithms: string | null;
  methods: string | null;
  records: LocalRecord[];
  metadata: Record<string, LocalMetadata>;
  history: SearchHistoryItem[];
  historyEnabled: boolean;
};

let connection: Promise<IDBDatabase> | undefined;
function db(): Promise<IDBDatabase> {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(LOCAL_LIBRARY_DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onblocked = () => reject(new Error("Close other AES tabs, then reopen Library."));
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const database = request.result;
        database.onversionchange = () => { database.close(); connection = undefined; };
        resolve(database);
      };
    }).catch(cause => { connection = undefined; throw cause; });
  }
  return connection;
}

function adapt(snapshot: LibrarySnapshot): LibraryStorage {
  return {
    getItem(key) { return key === LIBRARY_STORAGE_KEY ? snapshot.algorithms : key === METHOD_LIBRARY_KEY ? snapshot.methods : null; },
    setItem(key, value) {
      if (key === LIBRARY_STORAGE_KEY) snapshot.algorithms = value;
      else if (key === METHOD_LIBRARY_KEY) snapshot.methods = value;
      else throw new Error("Unexpected Library storage key.");
    },
  };
}

function putMetadata(snapshot: LibrarySnapshot, id: string, details: LocalMetadata) {
  Object.defineProperty(snapshot.metadata, id, {value: details, enumerable: true, configurable: true, writable: true});
}

function migrate(): LibrarySnapshot {
  const records = loadLibrary(localStorage);
  const methods = loadMethods(localStorage);
  return { algorithms: exportLibrary(records), methods: exportMethods(methods), records: [],
    metadata: {}, history: [], historyEnabled: false };
}

function notify() {
  window.dispatchEvent(new Event(EVENT));
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(true);
    channel.close();
  }
}

export function subscribeLibrary(refresh: () => void) {
  const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CHANNEL) : undefined;
  channel?.addEventListener("message", refresh);
  window.addEventListener(EVENT, refresh);
  window.addEventListener("focus", refresh);
  return () => {
    channel?.close();
    window.removeEventListener(EVENT, refresh);
    window.removeEventListener("focus", refresh);
  };
}

async function transaction<T>(visit: (snapshot: LibrarySnapshot) => T, write: boolean | ((result: T) => boolean) = false): Promise<T> {
  const database = await db();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const read = store.get(SNAPSHOT);
    let result: T;
    let failure: unknown;
    let committedWrite = false;
    read.onsuccess = () => {
      try {
        const existing = read.result as LibrarySnapshot | undefined;
        const snapshot = existing ?? migrate();
        result = visit(snapshot);
        committedWrite = typeof write === "function" ? write(result) : write;
        if (committedWrite || !existing) store.put(snapshot, SNAPSHOT);
      } catch (cause) {
        failure = cause;
        tx.abort();
      }
    };
    tx.onabort = () => reject(failure ?? tx.error ?? new Error("Library transaction was aborted."));
    tx.oncomplete = () => { resolve(result); if (committedWrite) notify(); };
  });
}

export function readLocalLibrary() {
  return transaction(snapshot => ({...snapshot, metadata: Object.assign(Object.create(null), snapshot.metadata) as LibrarySnapshot["metadata"],
    algorithms: loadLibrary(adapt(snapshot)), methods: loadMethods(adapt(snapshot))}));
}

export function withIndexedLibraryStorage<T>(update: (storage: LibraryStorage) => T): Promise<T> {
  return transaction(snapshot => update(adapt(snapshot)), true);
}

export function saveIndexedAlgorithm<T extends { entry: { id: string }; duplicate: boolean }>(
  method: boolean, model: string, save: (storage: LibraryStorage) => T,
) {
  return transaction(snapshot => {
    const result = save(adapt(snapshot));
    const id = method ? `method:${result.entry.id}` : result.entry.id;
    if (!result.duplicate || !snapshot.metadata[id]?.model) {
      const previous = Object.hasOwn(snapshot.metadata, id) ? snapshot.metadata[id] : {tags: [], notes: "", favorite: false};
      putMetadata(snapshot, id, {...previous, model});
    }
    return result;
  }, true);
}

export function saveLocalRecord(record: LocalRecord) {
  return transaction(snapshot => {
    if (!snapshot.records.some(item => item.id === record.id)) snapshot.records.push(record);
    return record.id;
  }, true);
}

export function deleteLocalRecord(id: string) {
  return transaction(snapshot => {
    snapshot.records = snapshot.records.filter(record => record.id !== id);
    delete snapshot.metadata[id];
  }, true);
}

export function setRecordMetadata(id: string, metadata: LocalMetadata) {
  return transaction(snapshot => {
    putMetadata(snapshot, id, normalizeMetadata(metadata));
  }, true);
}

export function setSearchHistory(enabled: boolean) {
  return transaction(snapshot => { snapshot.historyEnabled = enabled; }, true);
}

export function clearSearchHistory() {
  return transaction(snapshot => { snapshot.history = []; }, true);
}

export function recordSearch(entry: Omit<SearchHistoryItem, "id" | "at">) {
  return transaction(snapshot => {
    if (!snapshot.historyEnabled) return false;
    snapshot.history.unshift({...entry, id: crypto.randomUUID(), at: new Date().toISOString()});
    snapshot.history.splice(MAX_HISTORY);
    return true;
  }, value => value);
}

export function exportLocalLibrary() {
  return transaction(snapshot => JSON.stringify({schemaId: "AES_LOCAL_LIBRARY", version: 1, ...snapshot}));
}

function checkedHistory(items: unknown, enabled: unknown): SearchHistoryItem[] {
  if (typeof enabled !== "boolean" || !Array.isArray(items) || items.length > MAX_HISTORY) throw new Error("Invalid search history.");
  return items.map(item => {
    if (!isRecord(item) || typeof item.id !== "string" || item.id.length > 100 || !isTimestamp(item.at) ||
        !["cfop", "roux", "zz", "evaluate"].includes(String(item.method)) ||
        typeof item.stage !== "string" || item.stage.length > 40 ||
        typeof item.status !== "string" || item.status.length > 40 ||
        typeof item.elapsedMs !== "number" || !Number.isFinite(item.elapsedMs) || item.elapsedMs < 0 ||
        typeof item.verifiedCount !== "number" || !Number.isInteger(item.verifiedCount) || item.verifiedCount < 0 ||
        (item.provenLength !== undefined && (typeof item.provenLength !== "number" || !Number.isInteger(item.provenLength) || item.provenLength < 0))) throw new Error("Invalid search history item.");
    return {id: item.id, at: item.at, method: item.method as HistoryMethod, stage: item.stage, status:item.status,
      elapsedMs: item.elapsedMs, verifiedCount: item.verifiedCount, provenLength: item.provenLength};
  });
}

export function importLocalLibrary(backup: unknown) {
  if (!isRecord(backup) || backup.schemaId !== "AES_LOCAL_LIBRARY" || backup.version !== 1 ||
      !(backup.algorithms === null || typeof backup.algorithms === "string") ||
      !(backup.methods === null || typeof backup.methods === "string") ||
      !Array.isArray(backup.records) || backup.records.length > MAX_IMPORT_RECORDS || !isRecord(backup.metadata)) {
    throw new Error("Invalid AES Local Library backup.");
  }
  const input = {algorithms: backup.algorithms, methods: backup.methods};
  const existingFormat = (key: string) => key === LIBRARY_STORAGE_KEY ? input.algorithms : input.methods;
  const algorithms = loadLibrary({getItem: existingFormat, setItem() { throw new Error("Read-only restore input."); }});
  const methods = loadMethods({getItem: existingFormat, setItem() { throw new Error("Read-only restore input."); }});
  if (algorithms.length + methods.length + backup.records.length > MAX_IMPORT_RECORDS) throw new Error("Library restore exceeds the import limit.");
  const records = backup.records.map(parseLocalRecord);
  const history = checkedHistory(backup.history, backup.historyEnabled);
  const metadata = new Map(Object.entries(backup.metadata).map(([id, value]) => [id, normalizeMetadata(value)]));
  return transaction(snapshot => {
    const currentAlgorithms = loadLibrary(adapt(snapshot));
    const currentMethods = loadMethods(adapt(snapshot));
    let added = 0, skipped = 0;
    function add<T>(current: T[], incoming: readonly T[], key: (item: T) => string) {
      const keys = new Set(current.map(key));
      for (const record of incoming) {
        const id = key(record);
        if (keys.has(id)) { skipped++; continue; }
        current.push(record);
        keys.add(id);
        const details = metadata.get(id);
        if (details) putMetadata(snapshot, id, details);
        added++;
      }
    }
    add(currentAlgorithms, algorithms, item => item.id);
    add(currentMethods, methods, item => `method:${item.id}`);
    add(snapshot.records, records, item => item.id);
    snapshot.algorithms = exportLibrary(currentAlgorithms);
    snapshot.methods = exportMethods(currentMethods);
    // Importing data does not opt a browser into future tracking.
    if (history.length > 0) {
      const current = new Set(snapshot.history.map(item => item.id));
      snapshot.history = [...snapshot.history, ...history.filter(item => !current.has(item.id))]
        .sort((a,b) => b.at.localeCompare(a.at)).slice(0, MAX_HISTORY);
    }
    return {added, skipped};
  }, true);
}
