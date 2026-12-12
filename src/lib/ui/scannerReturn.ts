import { CUBE_FACES, OPPOSITE, type CubeFace } from "../cube/executionNotation";
import type { F2LSlot } from "../cfop-solver/detection";
import type { SearchStrategy } from "../cfop-solver/substep-types";
import type { SolverMethod } from "./solverInput";
import { consumeScannerDraftHandoffV1, parseScannerDraftHandoffV1, scannerHandoffToCubeDraftV1 } from "./scannerDraftHandoffV1";

export type SolverView = "full" | "stage" | "analysis";
export type ScannerContext = {
  method: SolverMethod; view: SolverView; stage: string; goal: "cross" | "f2l" | "oll" | "pll";
  down: CubeFace; front: CubeFace; slot: F2LSlot; strategy: SearchStrategy; depth: "standard" | "deep";
  extra?: number; slices?: boolean; wide?: boolean; rotations?: boolean;
};
const searchStages = {
  cfop: ["complete","partial","f2l","oll","pll"],
  roux: ["first-block","second-block","cmll","lse"],
  zz: ["eo","eocross","zz-f2l","ocll","zz-pll"],
};
const key = (id: string) => "aes-scan-context-v1:" + id;
export const scannerReturnStorageKey = (id: string) => "aes-scan-reviewed-v1:" + id;

export function validScannerReturnId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function scannerReturnPath(value: unknown) {
  return validScannerReturnId(value) ? "/solver?scan=" + value : "/solver";
}

export function beginScannerReturn(storage: Storage, context: ScannerContext) {
  // Only one pending transfer per tab. The next launch supersedes any abandoned scan.
  for (const name of Object.keys(storage)) {
    if (name.startsWith("aes-scan-context-v1:") || name.startsWith("aes-scan-reviewed-v1:")) storage.removeItem(name);
  }
  const id = crypto.randomUUID();
  storage.setItem(key(id), JSON.stringify({ ...context, at:Date.now() }));
  return "/detect?scan=" + id;
}

export function consumeSolverScan(storage: Storage, id: string | null) {
  if (!id) {
    const draft = consumeScannerDraftHandoffV1(storage);
    return draft ? {draft, context:null} : null;
  }
  if (!validScannerReturnId(id)) return null;
  const draftDocument = storage.getItem(scannerReturnStorageKey(id));
  const contextDocument = storage.getItem(key(id));
  storage.removeItem(scannerReturnStorageKey(id));
  storage.removeItem(key(id));
  if (!draftDocument || !contextDocument || contextDocument.length > 1024) return null;
  const handoff = parseScannerDraftHandoffV1(draftDocument);
  if (!handoff) return null;
  try {
    const row = JSON.parse(contextDocument);
    if (!row || (row.method !== "cfop" && row.method !== "roux" && row.method !== "zz") ||
        !searchStages[row.method as SolverMethod].includes(row.stage) || !["full","stage","analysis"].includes(row.view) ||
        !["cross","f2l","oll","pll"].includes(row.goal) ||
        !CUBE_FACES.includes(row.down) || !CUBE_FACES.includes(row.front) || row.down === row.front || OPPOSITE[row.down as CubeFace] === row.front ||
        !["FR","FL","BR","BL"].includes(row.slot) || !["shortest","multi-objective"].includes(row.strategy) ||
        !["standard","deep"].includes(row.depth) || !Number.isFinite(row.at) || Date.now() - row.at > 30 * 60_000 || row.at > Date.now()) return null;
    const extra = Number.isInteger(row.extra) && row.extra >= 0 && row.extra <= 20 ? row.extra as number : undefined;
    return {draft:scannerHandoffToCubeDraftV1(handoff), context:{...row, extra,
      slices:row.slices === true, wide:row.wide === true, rotations:row.rotations === true} as ScannerContext};
  } catch { return null; }
}
