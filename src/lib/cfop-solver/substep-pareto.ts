import type { CandidateAnalysis } from "./substep-types";

export const REFERENCE_OBJECTIVES = [
  { key: "fingerDemand", label: "Finger" },
  { key: "gripDemand", label: "Grip" },
  { key: "orientationDemand", label: "Orientation" },
  { key: "continuityDemand", label: "Continuity" },
] as const;

export type Objectives = readonly [number, number, number, number, number];
export type ComparisonPoint = Readonly<{ identity: string; objectives: Objectives }>;
type PointInput = ComparisonPoint | Objectives;
function pointIdentity(point: PointInput) {
  return "identity" in point ? point.identity : "unscoped";
}
function pointVector(point: PointInput) {
  return comparisonVector("objectives" in point ? point.objectives : point);
}
function assertCompatible(expected: string | undefined, point: PointInput) {
  const identity = pointIdentity(point);
  if (expected !== undefined && expected !== identity) throw new Error("Incompatible execution comparison policies.");
  return identity;
}

type Row<T> = { value: T; objectives: Objectives; equalKey: string };
type Named = { algorithm: string };

export function comparisonObjectives(turnCount: number, analysis: CandidateAnalysis): Objectives | null {
  if (analysis.status !== "demand") return null;
  const { fingerDemand, gripDemand, orientationDemand, continuityDemand } = analysis.totals;
  return [turnCount, fingerDemand, gripDemand, orientationDemand, continuityDemand];
}

// Use a fixed 1e-9 resolution for model values, independently of display
// rounding. Comparing these values exactly keeps equality transitive.
function comparisonVector(values: Objectives): Objectives {
  if (!values.every(Number.isFinite)) throw new Error("Pareto objectives must be finite.");
  const stable = (value: number) => Number(value.toFixed(9));
  return [values[0], stable(values[1]), stable(values[2]), stable(values[3]), stable(values[4])];
}

function dominates(a: Objectives, b: Objectives) {
  return a.every((value, index) => value <= b[index]) && a.some((value, index) => value < b[index]);
}

export function paretoDominates(a: Objectives, b: Objectives) {
  return dominates(comparisonVector(a), comparisonVector(b));
}

function byNotation(a: Named, b: Named) {
  return a.algorithm < b.algorithm ? -1 : a.algorithm > b.algorithm ? 1 : 0;
}

function compareAt<T extends Named>(a: Row<T>, b: Row<T>, objective: number) {
  for (let offset = 0; offset < 5; offset++) {
    const index = (objective + offset) % 5;
    const delta = a.objectives[index] - b.objectives[index];
    if (delta) return delta;
  }
  return byNotation(a.value, b.value);
}

function minima<T extends Named>(rows: readonly Row<T>[]) {
  if (!rows.length) return [];
  return Array.from({ length: 5 }, (_, index) =>
    rows.reduce((best, row) => {
      // Keep the first witness of the shortest length, even if its model
      // vector is dominated by a later solution of the same length.
      const order = index === 0 ? row.objectives[0] - best.objectives[0] : compareAt(row, best, index);
      return order < 0 ? row : best;
    }));
}

export function summarizePareto<T extends Named>(items: readonly T[], objectivesFor: (item: T) => PointInput | null) {
  const rows: Row<T>[] = [];
  let identity: string | undefined;
  for (const value of items) {
    const point = objectivesFor(value);
    if (!point) continue;
    identity = assertCompatible(identity, point);
    rows.push({ value, objectives: pointVector(point), equalKey: "" });
  }
  return {
    extremeAlgorithms: minima(rows).map(row => row.value.algorithm),
    nondominated: new Set(rows.filter(row => !rows.some(other => dominates(other.objectives, row.objectives)))
      .map(row => row.value.algorithm)),
    comparableCount: rows.length,
  };
}

export class ParetoArchive<T extends Named> {
  private rows = new Map<string, Row<T> & { dominators: number }>();
  private capacity: number;
  private identity: string | undefined;

  constructor(capacity = 128) {
    this.capacity = Math.max(5, Math.min(128, capacity));
  }

  has(algorithm: string) {
    return this.rows.has(algorithm);
  }

  get size() {
    return this.rows.size;
  }

  values() {
    return [...this.rows.values()].map(row => row.value);
  }

  // Prioritize extrema and the current front in bounded progress messages.
  preview(limit: number) {
    const retained = [...this.rows.values()];
    const rows = [...retained].sort((a, b) => compareAt(a, b, 0));
    const ordered = new Set([...minima(retained), ...rows.filter(row => !row.dominators), ...rows]);
    return [...ordered].slice(0, limit).map(row => row.value);
  }

  private remove(row: Row<T>) {
    this.rows.delete(row.value.algorithm);
    for (const remaining of this.rows.values()) {
      if (dominates(row.objectives, remaining.objectives)) remaining.dominators--;
    }
  }

  keepThrough(turnLimit: number) {
    for (const row of this.rows.values()) {
      if (row.objectives[0] > turnLimit) this.remove(row);
    }
  }

  offer(value: T, values: PointInput) {
    const objectives = pointVector(values);
    this.identity = assertCompatible(this.identity, values);
    if (this.has(value.algorithm)) return false;
    const equalKey = objectives.join("/");
    const row = { value, objectives, equalKey, dominators: 0 };
    const equal = [...this.rows.values()].filter(other => other.equalKey === equalKey);
    if (equal.length >= 3) {
      const last = equal.reduce((worst, other) => byNotation(other.value, worst.value) > 0 ? other : worst);
      if (byNotation(value, last.value) >= 0) return false;
      this.remove(last);
    }
    for (const existing of this.rows.values()) {
      if (dominates(existing.objectives, objectives)) row.dominators++;
      if (dominates(objectives, existing.objectives)) existing.dominators++;
    }
    this.rows.set(value.algorithm, row);
    if (this.size > this.capacity) {
      const rows = [...this.rows.values()];
      const protectedRows = new Set(minima(rows));
      // Keep per-length extrema where space permits. A shorter discovery
      // can later trim whole lengths without losing the remaining extrema.
      const byLength = new Map<number, typeof rows>();
      for (const member of rows) {
        const length = member.objectives[0];
        const group = byLength.get(length) ?? [];
        group.push(member);
        byLength.set(length, group);
      }
      for (const group of byLength.values()) {
        for (const extreme of minima(group)) {
          if (protectedRows.size < this.capacity) protectedRows.add(extreme);
        }
      }
      const eligible = rows.filter(member => !protectedRows.has(member));
      const dominated = eligible.filter(member => member.dominators);
      const crowded = dominated.length ? [] :
        eligible.filter(member => rows.some(other => other !== member && other.equalKey === member.equalKey));
      const pool = dominated.length ? dominated : crowded.length ? crowded : eligible;
      // Evict the most-dominated row first. Rotate the objective tie-break
      // by path length coverage, and use notation as the final stable tie.
      const axis = byLength.size % 5;
      const worst = pool.reduce((a, b) => b.dominators > a.dominators ||
        (b.dominators === a.dominators && compareAt(b, a, axis) > 0) ? b : a);
      this.remove(worst);
    }
    return this.has(value.algorithm);
  }
}
