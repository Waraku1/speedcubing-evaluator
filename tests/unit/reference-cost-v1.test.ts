import { describe, expect, it } from "vitest";
import { parseExecutionMove } from "@/lib/cube/executionNotation";
import { referenceCostAnalysis, referenceCostForMove } from "@/lib/experimental-execution/referenceCostV1";

describe("unclipped layer reference costs (separate hypothesis)", () => {
  const moves = ["U","R","F","D","L","B","M","E","S","Uw","Rw","Fw","Dw","Lw","Bw","x","y","z"]
    .flatMap(base => ["","'","2"].map(suffix => parseExecutionMove(base + suffix)));
  it("defines finite nonnegative costs for all 54 tokens", () => {
    expect(new Set(moves).size).toBe(54);
    for (const token of moves) expect(Object.values(referenceCostForMove(token))
      .every(value => Number.isFinite(value) && value >= 0)).toBe(true);
  });
  it("scales half layer turns and uses a distinct rotation convention", () => {
    const a=referenceCostForMove("R"),b=referenceCostForMove("R2");
    for (const key of Object.keys(a) as (keyof typeof a)[]) expect(b[key]).toBeCloseTo(2*a[key]);
    expect(referenceCostForMove("y2")).toEqual({fingerCost:0,gripCost:1,orientationCost:2,continuityCost:1});
    expect(referenceCostForMove("Rw")).toEqual(referenceCostForMove("R"));
    expect(referenceCostForMove("Uw").gripCost).toBe(3);
  });
  it("does not saturate on long sequences and preserves explicit evidence", () => {
    const result=referenceCostAnalysis(Array.from({length:40},()=>parseExecutionMove("B")));
    expect(result.evidence).toBe("MODEL_ASSUMPTION");
    expect(result.totals.gripCost).toBeCloseTo(120);
    expect(result.totals.orientationCost).toBeCloseTo(4);
    expect(result.totals.continuityCost).toBeCloseTo(48);
    expect(result.steps).toHaveLength(40);
  });
  it("preserves an empty trace and rejects invalid tokens", () => {
    expect(Object.values(referenceCostAnalysis([]).totals)).toEqual([0,0,0,0]);
    expect(()=>referenceCostForMove("X" as never)).toThrow();
  });
});
