import {it,expect} from "vitest";
import Cube from "cubejs";
import {costs, detailed22, alternate22, coverageAnalysis} from "@/lib/experimental-execution/coverage";
import {profile21} from "@/lib/experimental-execution/v2_1/contracts";
import {parseExecutionAlgorithm, parseExecutionMove} from "@/lib/cube/executionNotation";
import {SOLVED_STATE} from "@/lib/cube/moves";
import {replayExecution} from "@/lib/cfop-solver/substep-frame";
import {fixedFrame} from "@/lib/goal-search/physical";
import {preferenceScores} from "@/lib/ui/preferenceRanking";
import {continuousAnalysis,segmentTotals} from "@/app/solver/execution-analysis";
import {normalizeMetadata,newSegmentRecord,parseLocalRecord} from "@/lib/local-library/records";
import {solveCFOPAlternativesFromState} from "@/lib/cfop-solver/cfop-solver";
import {publicAlternative} from "@/lib/integration/CFOPAlternativesServiceV1";
import {buildCandidate} from "@/app/solver/cfop-playback";
import {directedPlan} from "@/app/solver/execution-plan";
import {searchGoal} from "@/lib/goal-search/search";
import {searchSubstep} from "@/lib/cfop-solver/substep-search";

const frame=fixedFrame("D","F");
const tokens="U R F D L B M E S Uw Rw Fw Dw Lw Bw x y z".split(" ").flatMap(base=>["","'","2"].map(s=>parseExecutionMove(base+s)));
const replay=(s:string)=>replayExecution(SOLVED_STATE,parseExecutionAlgorithm(s));
it("inventories every standalone token independently of sequence context",()=>{
  const catalog=[], described=[];
  for(const token of tokens){
    const r=replay(token);
    const a=coverageAnalysis(r,frame,detailed22);
    const b=coverageAnalysis(r,frame,costs);
    expect(a.point && b.point).toBeTruthy();
    const step=a.trace![0];
    if(step.technique?.claims.length) catalog.push(token);
    if(step.events.some(e=>e.kind==="DRIVE" && e.detail.evidence==="SOURCE_DESCRIBED")) described.push(token);
    if(!step.technique?.claims.length) expect(step.observations.fingerEngagements.value).toBeNull();
    expect(step.alternatives.length).toBeGreaterThan(0);
    expect(step.observations.rotationMagnitude.value).toBe(/^[xyz]/.test(token)?token.endsWith("2")?2:1:0);
  }
  console.log({catalog,described});
  expect(tokens).toHaveLength(54);
});
it("separates policies, verifies metadata and charges continuous re-entry",()=>{
  const r=replay("B2 y2 Rw E' S");
  const rows=[costs,detailed22,alternate22,profile21()].map(p=>continuousAnalysis(r,p));
  expect(rows[3].point).toBeNull();
  expect(preferenceScores(rows,r=>r.point,[1,1,1,1,1])?.scores.size).toBe(1);
  expect(new Set(rows.slice(0,3).map(r=>r.point?.identity)).size).toBe(3);
  expect(segmentTotals(rows[1],1,2)).not.toEqual(segmentTotals(continuousAnalysis({moves:["y2"],playback:r.playback.slice(1,3)},detailed22)));
  expect(rows[2].steps![0][0]).toBe(2);
  for(const profile of [costs,detailed22,alternate22]){
    expect(segmentTotals(continuousAnalysis(replay(""),profile))).toEqual([0,0,0,0]);
    const meta={notes:"",favorite:false,tags:[],model:JSON.stringify(profile)};
    expect(normalizeMetadata(meta).model).toEqual(meta.model);
    expect(()=>normalizeMetadata({...meta,model:JSON.stringify({...profile,extra:1})})).toThrow();
  }
});
it("measures verified CFOP, Roux, ZZ, long and rotated fixtures",()=>{
  const inputs = [
    searchSubstep({stage:"f2l",slot:"FR",facelets:new Cube().move("R U R'").asString(),down:"D",front:"F",depth:"standard",slices:false,strategy:"multi-objective",executionProfile:costs,timeBudgetMs:2400}).candidates[0],
    ...([["roux","lse","M U M2"],["zz","eocross","F R"]] as const).map(([method,id,s])=>searchGoal({
      goal:{method,id,version:1},facelets:new Cube().move(s).asString(),basis:"spatial",slot:null,depth:"standard",
      down:"D",front:"F",strategy:"multi-objective",executionProfile:costs,timeBudgetMs:2400}).candidates[0])
  ];
  for(const c of inputs) expect(c.coveragePoint?.identity).toContain(costs.model);
  const input=new Cube().move("R U2 F2 U' F L2 F' R U2").asString();
  const fixtures: {moves:readonly typeof tokens[number][];playback:readonly string[]}[]=[...inputs];
  solveCFOPAlternativesFromState(input,4,(c,i)=>{
    const parent=buildCandidate(input,"pll",publicAlternative(c,i));
    const plan=directedPlan(parent)!;
    fixtures.push(parent,plan);
    for(const profile of [costs,detailed22,alternate22]){
      const record=newSegmentRecord(plan,plan.segments.findIndex(s=>s.moves.length>0),"pll",profile);
      expect(parseLocalRecord(JSON.parse(JSON.stringify(record)))).toEqual(record);
      expect(()=>parseLocalRecord({...record,profile:profile21()})).toThrow();
    }
  });
  expect(fixtures).toHaveLength(11);
  for(const profile of [costs,detailed22,alternate22]){
    const start=performance.now();
    const results=fixtures.map(r=>coverageAnalysis(r,frame,profile));
    const ms=performance.now()-start;
    const steps=results.flatMap(r=>r.trace??[]);
    const described=steps.filter(s=>s.events.some(e=>e.kind==="DRIVE" && e.detail.evidence==="SOURCE_DESCRIBED")).length;
    console.log(JSON.stringify({profile,ms,actions:fixtures.map(r=>r.moves.length),described,complete:results.filter(r=>r.point).length}));
    expect(results.every(r=>r.point)).toBe(true);
  }
},45000);

it("keeps Legacy loads angle-independent and clipped while cost scaling remains additive",()=>{
  for(const face of "URFDLB"){
    const legacy=(suffix:string)=>segmentTotals(continuousAnalysis(replay(face+suffix),undefined));
    expect(legacy("")).toEqual(legacy("2"));
    expect(legacy("")).toEqual(legacy("'"));
  }
  const long=replay(Array(40).fill("B").join(" "));
  const [finger,...rest]=segmentTotals(continuousAnalysis(long,undefined));
  expect(finger).toBeCloseTo(48);
  rest.forEach((value,i)=>expect(value).toBeCloseTo([4,1,1][i],12));
  const all=replay(tokens.join(" "));
  const trace=coverageAnalysis(all,frame,detailed22).trace!;
  trace.slice(1).forEach((step,i)=>expect(step.before).toBe(trace[i].after));
  expect(coverageAnalysis(all,frame,costs).values[1]).toBeGreaterThan(4);
});
