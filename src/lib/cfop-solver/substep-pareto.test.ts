import { describe, expect, it } from "vitest";
import { comparisonObjectives, paretoDominates, ParetoArchive, summarizePareto, type Objectives } from "./substep-pareto";

const base: Objectives = [6, 4.2, 4, 0.14, 1];
const longer: Objectives = [7, 3.84, 1.4, 0, 0.7];
const worse: Objectives = [7, 4.5, 4, 0.14, 1];

describe("Pareto archive", () => {
  it("requires componentwise improvement, treats equality consistently and rejects non-finite inputs", () => {
    expect(paretoDominates(base, worse)).toBe(true);
    expect(paretoDominates(base, base)).toBe(false);
    expect(paretoDominates(base, longer)).toBe(false);
    expect(paretoDominates(longer, base)).toBe(false);
    expect(paretoDominates(base, [6, 4.2 + 1e-12, 4, 0.14, 1])).toBe(false);
    expect(paretoDominates(base, [6, 4.20001, 4, 0.14, 1])).toBe(true);
    expect(() => paretoDominates([6, NaN, 0, 0, 0], base)).toThrow("finite");
    expect(() => new ParetoArchive().offer({ algorithm: "invalid" }, [6, 2, 3, Infinity, 0])).toThrow("finite");
  });

  it("retains a deterministic, bounded set of distinct equal vectors", () => {
    const archive = new ParetoArchive();
    for (const algorithm of ["E", "B", "D", "A", "C", "A"]) archive.offer({ algorithm }, base);
    expect(archive.values().map(entry => entry.algorithm).sort()).toEqual(["A", "B", "C"]);
    expect(archive.offer({ algorithm: "A" }, longer)).toBe(false);
  });

  it("preserves extrema and shortest when the capacity is exceeded, updating dominance after a trim", () => {
    const retained: Record<string, Objectives> = {
      shortest: [3, 10, 10, 10, 10], finger: [6, 0, 10, 10, 10],
      grip: [6, 10, 0, 10, 10], orientation: [6, 10, 10, 0, 10], continuity: [6, 10, 10, 10, 0],
      middling: [7, 8, 8, 8, 8],
    };
    const archive = new ParetoArchive(5);
    for (const [algorithm, vector] of Object.entries(retained)) archive.offer({ algorithm }, vector);
    expect(archive.values().map(row => row.algorithm)).toEqual(["shortest", "finger", "grip", "orientation", "continuity"]);
    archive.keepThrough(5);
    expect(archive.values()).toEqual([{ algorithm: "shortest" }]);
  });

  it("keeps a dominated shortest witness under capacity pressure", () => {
    const archive = new ParetoArchive(5);
    archive.offer({ algorithm: "first proved" }, [6, 10, 10, 10, 10]);
    archive.offer({ algorithm: "improved same length" }, [6, 0, 10, 10, 10]);
    archive.offer({ algorithm: "grip" }, [7, 10, 0, 10, 10]);
    archive.offer({ algorithm: "orientation" }, [7, 10, 10, 0, 10]);
    archive.offer({ algorithm: "continuity" }, [7, 10, 10, 10, 0]);
    archive.offer({ algorithm: "middle" }, [8, 5, 5, 5, 5]);
    expect(archive.has("first proved")).toBe(true);
    expect(archive.has("improved same length")).toBe(true);
    expect(archive.preview(1)[0].algorithm).toBe("first proved");
  });

  it("retains longer trades and excludes unsupported actions from numerical comparison", () => {
    const rows = [
      { algorithm: "short", objectives: base },
      { algorithm: "longer", objectives: longer },
      { algorithm: "dominated", objectives: worse },
      { algorithm: "slice", objectives: comparisonObjectives(1, { status: "unsupported", moves: ["M"] }) },
    ];
    const summary = summarizePareto(rows, row => row.objectives);
    expect(summary.comparableCount).toBe(3);
    expect([...summary.nondominated]).toEqual(["short", "longer"]);
    const archive = new ParetoArchive();
    for (const row of rows) if (row.objectives) archive.offer(row, row.objectives);
    expect(archive.preview(2).map(row => row.algorithm)).toEqual(["short", "longer"]);
  });
});
