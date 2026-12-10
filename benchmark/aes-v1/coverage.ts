import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { analyzeSubstep } from "../../src/lib/cfop-solver/substep-analysis";
import { executionComparisonPoint, executionComparisonPointV2, executionComparisonPoint21, executionProfileIdentity } from "../../src/lib/cfop-solver/substep-comparison";
import { replayExecution } from "../../src/lib/cfop-solver/substep-frame";
import { parseExecutionAlgorithm } from "../../src/lib/cube/executionNotation";
import { executionProfileV1 } from "../../src/lib/experimental-execution/contracts";
import { analyzeExecutionV1 } from "../../src/lib/experimental-execution/simulate";
import { profileV2 } from "../../src/lib/experimental-execution/v2/contracts";
import { analyzeExecutionV2 } from "../../src/lib/experimental-execution/v2/simulate";
import { profile21 } from "../../src/lib/experimental-execution/v2_1/contracts";
import { analyzeExecution21 } from "../../src/lib/experimental-execution/v2_1/simulate";
import { context, bytes, jsonl, ROOT, sha } from "./dataset";
import { cases, loadRecords, datasetHash } from "./run";

const output=ROOT+"/results";
const raw=readFileSync(output+"/search.jsonl");
const byId=new Map(cases.map(c=>[c.id,c]));
const rows=loadRecords(output+"/search.jsonl").filter(row=>byId.has(row.caseId) && /^([AB])-/.test(row.configuration));
const set=new Map<string,{caseId:string;algorithm:string;contextHash:string;turns:number}>();
for(const line of rows){
  const c=byId.get(line.caseId)!;
  const contextHash=sha(context(c).scope);
  for(const candidate of line.candidates){
    if(candidate.error) continue;
    const key=contextHash+"\t"+candidate.algorithm;
    if(!set.has(key)) set.set(key,{caseId:c.id,algorithm:candidate.algorithm,contextHash,turns:candidate.turns});
  }
}
const frozen=[...set].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,entry])=>entry);
const corpus=jsonl(frozen);
const hash=sha(corpus);
writeFileSync(output+"/algorithms.jsonl.gz",gzipSync(corpus));
const profiles=[executionProfileV1(),profileV2(),profile21()] as const;
const ids=["legacy-reference",...profiles.map(p=>p.model)];
writeFileSync(output+"/coverage-manifest.json",bytes({datasetHash, corpusHash:hash,searchRecordsHash:sha(raw),includedSearches:rows.length,
  count:frozen.length,profiles:{legacy:{sliceEstimates:false,startingState:"default",catalog:null}, v1:profiles[0],v2:profiles[1],v21:profiles[2]}}));
const analyses:string[]=[];
for(const [index,entry] of frozen.entries()){
  const c=byId.get(entry.caseId)!;
  const {state,frame}=context(c);
  const moves=parseExecutionAlgorithm(entry.algorithm);
  const replay=replayExecution(state,moves);
  for(const [modelIndex,model] of ids.entries()){
    const start=performance.now();
    let complete:boolean, modeled:boolean[], known:Record<string,number>, unsupported:readonly string[], identity:string;
    if(modelIndex===0){
      const analysis=analyzeSubstep(moves);
      complete=analysis.status==="demand";
      unsupported=complete?[]:analysis.status==="unsupported"?analysis.moves:[];
      // Legacy emits no per-channel observations if any token is unsupported.
      modeled=moves.map(move=>!unsupported.includes(move));
      known=Object.fromEntries(["fingerDemand","gripDemand","orientationDemand","continuityDemand"].map(key=>[key,complete?moves.length:0]));
      identity="legacy-reference/default-start/outer-only";
    }else if(modelIndex===1){
      const analysis=analyzeExecutionV1(replay,frame,profiles[0],true);
      complete=executionComparisonPoint(entry.turns,analysis)!==null;
      modeled=analysis.trace.transitions.map(step=>!!step.technique);known={...analysis.coverage};unsupported=analysis.unknownTechniques;
      identity=executionProfileIdentity(profiles[0]);
    }else{
      const analysis=modelIndex===2?analyzeExecutionV2(replay,frame,profiles[1],true):analyzeExecution21(replay,frame,profiles[2],true);
      complete="driveEngagements" in analysis.observations?
        executionComparisonPointV2(entry.turns,analysis as ReturnType<typeof analyzeExecutionV2>)!==null:
        executionComparisonPoint21(entry.turns,analysis as ReturnType<typeof analyzeExecution21>)!==null;
      modeled=analysis.traces.find(trace=>trace.id===analysis.primaryId)!.steps.map(step=>!!step.technique);
      known=Object.fromEntries(Object.entries(analysis.observations).map(([key,value])=>[key,value.knownActions]));
      unsupported=analysis.unknownTechniques;
      identity=executionProfileIdentity(modelIndex===2?profiles[1]:profiles[2]);
    }
    analyses.push(bytes({index,model,identity,complete,moves:moves.map((token,i)=>[token,modeled[i]]),
      channels:Object.fromEntries(Object.entries(known).map(([key,count])=>[key,{known:count,unknown:moves.length-count}])),
      unsupported,elapsedMs:performance.now()-start}));
  }
}
writeFileSync(output+"/coverage.jsonl.gz",gzipSync(analyses.join("")));
