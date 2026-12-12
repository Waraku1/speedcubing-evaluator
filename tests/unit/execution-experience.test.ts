import Cube from "cubejs";
import {describe,expect,it} from "vitest";
import {buildCandidate} from "@/app/solver/cfop-playback";
import {conjugate,directedPlan,originalPlan} from "@/app/solver/execution-plan";
import {continuousAnalysis,segmentTotals} from "@/app/solver/execution-analysis";
import {rotateAlgorithmForSlot} from "@/lib/cfop-solver/f2l-cases";
import {executionCounts} from "@/lib/cube/executionNotation";
import {SOLVED_STATE, type Move} from "@/lib/cube/moves";
import {executionProfileV1} from "@/lib/experimental-execution/contracts";
import {profileV2} from "@/lib/experimental-execution/v2/contracts";
import {profile21} from "@/lib/experimental-execution/v2_1/contracts";
import {newSegmentRecord,parseLocalRecord} from "@/lib/local-library/records";
import {capturePose} from "@/lib/detect/scannerCaptureV1";
import {solveCFOPAlternativesFromState} from "@/lib/cfop-solver/cfop-solver";
import {publicAlternative} from "@/lib/integration/CFOPAlternativesServiceV1";

const scramble = "R U2 F2 U' F L2 F' R U2";
const input = new Cube().move(scramble).asString();
describe("CFOP execution", () => {
  it("conjugates every face turn in four y frames", () => {
    for (const [index,rotation] of ["","y","y2","y'"].entries()) {
      for (const face of "URFDLB") for (const suffix of ["","'","2"]) {
        const move = (face + suffix) as Move;
        expect(Cube.fromString(input).move(rotation).move(conjugate(move,index)).asString())
          .toBe(Cube.fromString(input).move(move).move(rotation).asString());
      }
    }
  });
  it("restores the exact full and partial endpoints of asymmetric solutions", () => {
    let count = 0;
    let boundaries = 0;
    let overhead = 0;
    solveCFOPAlternativesFromState(input,4,(candidate,ordinal) => {
      const source = publicAlternative(candidate,ordinal);
      for (const goal of ["cross","f2l","oll","pll"] as const) {
        const parent = buildCandidate(input, goal, source);
        expect(originalPlan(parent).playback).toBe(parent.playback);
        const start = performance.now();
        const variant = directedPlan(parent)!;
        overhead += performance.now() - start;
        count++;
        expect(variant.playback.at(-1)).toBe(parent.finalState);
        expect(executionCounts(variant.moves).rotationCount).toBeLessThanOrEqual(3);
        for (const [index,row] of variant.segments.entries()) {
          boundaries++;
          const expected = Cube.fromString(parent.segments[index].stateAfter).move(["","y","y2","y'"][row.direction]);
          expect(row.stateAfter).toBe(expected.asString());
          expect(Cube.fromString(row.stateBefore).move(row.moves.join(" ")).asString()).toBe(row.stateAfter);
        }
      }
    });
    expect(count).toBe(16);
    console.info({count,boundaries,overhead});
  },30000);
  it("round-trips a back-slot practice segment and rejects altered provenance", () => {
    const fr = ["R","U","R'"] as const;
    const br = rotateAlgorithmForSlot(fr,"BR");
    const moves = [...br,...fr];
    const state = new Cube().move(moves.toReversed().map(move => move.endsWith("'") ? move[0] : move + "'").join(" ")).asString();
    const parent = buildCandidate(state,"pll",{ordinal:1,strategy:"DEFAULT",solution:{moves},
      phases:{cross:{moves:[]},f2l:{moves,solvedOrder:["BR","FR"],stages:[{slot:"BR",moves:br},{slot:"FR",moves:fr}]},
        oll:{moves:[]},pll:{moves:[]}}});
    expect(parent.finalState).toBe(SOLVED_STATE);
    for (const plan of [originalPlan(parent),directedPlan(parent)!]) {
      const index = plan.segments.findIndex(row => row.slot === "BR");
      const record = newSegmentRecord(plan,index,"pll",profile21());
      expect(parseLocalRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
      for (const patch of [{finalState:SOLVED_STATE},{slot:"BL"},{moves:[]},{index:0},{frame:"wrong"}]) {
        expect(() => parseLocalRecord({...record,...patch})).toThrow();
      }
      for (const profile of [undefined,executionProfileV1(),profileV2(),profile21()]) {
        const analysis = continuousAnalysis(plan,profile);
        if (analysis.point) expect(segmentTotals(analysis)).toEqual(analysis.point.objectives.slice(1));
        if (!profile && plan.variant) expect(analysis.point).toBeNull();
        const next = plan.segments[index+1];
        const isolated = continuousAnalysis({moves:next.moves, playback:plan.playback.slice(next.start,next.end+1)},profile);
        if (!profile && !plan.variant) expect(segmentTotals(analysis,next.start,next.end)).not.toEqual(segmentTotals(isolated));
      }
    }
  });
  it("assigns even missing or contradictory centers without changing asymmetric neighbors", () => {
    const faces = capturePose(1,[{at:0,colors:[..."URFDDLBNUUUUUNRRFNULRUFBDRN"].map(value => value as "U"|"R"|"F"|"D"|"L"|"B"|"N")}]);
    expect(faces.U?.join("")).toBe("UNBLUDFRU");
    expect(faces.R?.join("")).toBe("UUUURRRFN");
    expect(faces.B?.[4]).toBe("B");
  });
});
