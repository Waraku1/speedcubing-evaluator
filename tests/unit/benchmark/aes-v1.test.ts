import Cube from "cubejs";
import { readFileSync } from "node:fs";
import { describe,expect,it } from "vitest";
import { acceptUnique, context, generate, makeCase, ROOT, sha, stages } from "../../../benchmark/aes-v1/dataset";
import { existing, front, measure, configurations, type RecordRow } from "../../../benchmark/aes-v1/run";
import { goalPredicate, oracle, verify } from "../../../benchmark/aes-v1/verify";
import { parseExecutionAlgorithm, executionCounts } from "../../../src/lib/cube/executionNotation";
import { analyzeSubstep } from "../../../src/lib/cfop-solver/substep-analysis";
import { replayExecution } from "../../../src/lib/cfop-solver/substep-frame";

describe("AES benchmark",()=>{
  it("matches the frozen dataset, prerequisites, incomplete independent goals and stable hashes",()=>{
    const run=generate();
    expect(run.dataset).toBe(readFileSync(ROOT+"/data/dataset.jsonl","utf8"));
    expect(run.manifest).toBe(readFileSync(ROOT+"/data/manifest.json","utf8"));
    expect(JSON.parse(run.manifest).datasetHash).toBe(sha(run.dataset));
    expect(run.cases).toHaveLength(288);
    for(const row of run.cases){
      const prepared=context(row);
      expect(prepared.ready).toBe(true);
      const cube=Cube.fromString(prepared.state);
      expect(goalPredicate(row,cube)(cube)).toBe(false);
    }
    const seen=new Set<string>();
    expect(acceptUnique(seen,run.cases[0].facelets)).toBe(true);
    expect(acceptUnique(seen,run.cases[0].facelets)).toBe(false);
    expect(()=>makeCase(stages[0],"U","invalid","supplement")).toThrow();
  });
  it("replays physical M tokens, checks topology and verifies independent shallow distances",()=>{
    const c=makeCase(stages[6],"M U","lse-smoke","supplement");
    const initial=context(c).state;
    const moves=parseExecutionAlgorithm("U' M'");
    const replay=replayExecution(initial,moves);
    const candidate={...executionCounts(moves),algorithm:moves.join(" "),moves,playback:replay.playback,auf:null,analysis:analyzeSubstep(moves)};
    expect(verify(c,initial,candidate)).toBeNull();
    expect(verify(c,initial,{...candidate,turnCount:1})).toMatch(/metric/);
    expect(verify(c,initial,{...candidate,playback:[initial,initial,initial]})).toMatch(/replay/);
    expect(oracle(c).distance).toBe(2);
    expect(oracle(c,0).distance).toBeNull();
    expect(oracle(makeCase(stages[2],"U2","pll-smoke","supplement")).distance).toBe(1);
  });
  it("resumes without replaying completed keys and rejects duplicates or drift",()=>{
    const c=makeCase(stages[6],"M","test","supplement");
    const row=measure(c,configurations[0]) as RecordRow;
    expect(row.verified).toBe(true);
    expect(existing([row]).has("test|A-standard")).toBe(true);
    expect(()=>existing([row,row])).toThrow(/duplicate/);
    expect(()=>existing([{...row,configHash:"different"}])).toThrow(/identity/);
  });
  it("excludes missing vectors and checks numerical scope before dominance",()=>{
    const row=(objectives:number[],identity="scope")=>({objectives,identity});
    expect(front([row([2,10]),row([3,9]),row([3,10]),null,row([2,10.00000000001])])).toEqual([true,true,false,false,true]);
    expect(()=>front([row([2,10]),row([3,9],"other")])).toThrow(/Incompatible/);
  });
});
