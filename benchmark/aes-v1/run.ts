import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync, execFileSync } from "node:child_process";
import { cpus, platform, release, totalmem, arch } from "node:os";
import { SOURCE, ROOT, bytes, context, sha, type Case } from "./dataset";
import { searchSubstepSteps } from "../../src/lib/cfop-solver/substep-search";
import { searchGoalSteps } from "../../src/lib/goal-search/search";
import { fixedPatterns } from "../../src/lib/goal-search/fixed-patterns";
import { goalPatterns } from "../../src/lib/cfop-solver/substep-patterns";
import { SOLVED_STATE } from "../../src/lib/cube/moves";
import { profile21 } from "../../src/lib/experimental-execution/v2_1/contracts";
import { comparisonForGoal } from "../../src/lib/goal-search/search";
import { summarizePareto } from "../../src/lib/cfop-solver/substep-pareto";
import type { SubstepResult } from "../../src/lib/cfop-solver/substep-types";
import { verify, oracle } from "./verify";

export const configurations = [
  {id:"A-standard",depth:"standard",multi:false,extra:0,model:"legacy"},
  {id:"A-deep",depth:"deep",multi:false,extra:0,model:"legacy"},
  ...["legacy","v2.1"].flatMap(model=>[0,2].map(extra=>({id:`B-${model}-${extra}`,depth:"standard" as const,multi:true,extra,model}))),
] as const;
type Config=typeof configurations[number];
export type RecordRow=ReturnType<typeof measure> & {processWallMs?:number};
const cfgHash=sha(bytes([configurations,profile21(),"cold-A-standard","planned-v1"]));
const raw=readFileSync(ROOT+"/data/dataset.jsonl");
export const datasetHash=sha(raw);
const manifest=JSON.parse(readFileSync(ROOT+"/data/manifest.json","utf8"));
if(manifest.datasetHash!==datasetHash) throw new Error("Frozen dataset hash mismatch");
export const cases:Case[]=raw.toString().trim().split("\n").map(line=>JSON.parse(line));
function drain<T>(g:Generator<void,T>) {let next=g.next();while(!next.done)next=g.next();return next.value;}
export function front<T extends {objectives:number[];identity:string}>(rows:readonly (T|null)[]) {
  const ids=new Set(rows.flatMap(row=>row?[row.identity]:[]));
  if(ids.size>1) throw new Error("Incompatible comparison scopes");
  const numeric=rows.map(row=>row?.objectives.map(n=>Number(n.toFixed(9)))??null);
  return numeric.map((v,i)=>v!==null&&!numeric.some((w,j)=>j!==i&&w!==null&&
    w.every((x,k)=>x<=v[k])&&w.some((x,k)=>x<v[k])));
}
const preheated=new Set<string>();
function prewarm(c:Case,p:ReturnType<typeof context>) {
  const key=bytes([c.goal,"slots" in p?p.slots:null,"patterns" in p?p.patterns:null,p.alphabet]);
  if(preheated.has(key)) return;
  const control={pause:()=>false,progress:()=>{}};
  if(c.goal.method==="cfop" && "slots" in p) drain(goalPatterns(SOLVED_STATE,c.goal.id,p.slots,p.alphabet.length,control));
  else if("patterns" in p) drain(fixedPatterns({...p,state:SOLVED_STATE},control));
  preheated.add(key);
}
export function measure(c:Case,config:Config,cold=false) {
  const p=context(c);
  if(!cold) prewarm(c,p);
  const settings={depth:config.depth,strategy:config.multi?"multi-objective" as const:"shortest" as const,
    extraTurns:config.extra,experimentalSliceDemand:false,executionProfile:config.model==="v2.1"?profile21():undefined};
  const budget=config.depth==="standard"?2400:15000;
  const started=performance.now();
  let witness:{candidate:SubstepResult['candidates'][number];ms:number}|null=null, proofMs:number|null=null, result:SubstepResult|null=null, failure:string|null=null;
  function progress(update:SubstepResult) {
    if (!witness && update.candidates.length) witness={candidate:update.candidates[0],ms:performance.now()-started};
    if(proofMs===null && update.provenLength!==null) proofMs=performance.now()-started;
  }
  try {
    result=c.goal.method==="cfop"?drain(searchSubstepSteps({...c,...settings,stage:c.goal.id,slot:c.slot??"FR",slices:true},progress,()=>false)):
      drain(searchGoalSteps({...c,...settings,goal:c.goal},progress,()=>false));
  } catch(error) { failure=String(error); }
  const elapsedMs=result?.elapsedMs??performance.now()-started;
  const verifyStart=performance.now();
  const first = witness as {candidate:SubstepResult['candidates'][number];ms:number}|null;
  const firstVerifiedMs=first && verify(c,p.state,first.candidate)===null ? first.ms : null;
  const candidates=(result?.candidates??[]).map(candidate=>{
    const error=verify(c,p.state,candidate);
    const point=config.multi && !error?comparisonForGoal(candidate,p.frame,p.scope,false):null;
    return {algorithm:candidate.algorithm,turns:candidate.turnCount, error,
      ...(error?{invalidCandidate:candidate}:{}),point:point?{identity:sha(point.identity),objectives:[...point.objectives]}:null};
  });
  const valid=candidates.filter(c=>!c.error);
  const nondominated=front(candidates.map(c=>c.point));
  const production=config.multi?summarizePareto(candidates,c=>c.point?{identity:c.point.identity,objectives:c.point.objectives as [number,number,number,number,number]}:null):null;
  const paretoAgreement=production?candidates.every((c,i)=>production.nondominated.has(c.algorithm)===nondominated[i]):null;
  const proof=result?.provenLength??null;
  const countMismatch=config.multi && result?.comparison &&
    (result.comparison.comparableCount!==candidates.filter(c=>c.point).length ||
    result.comparison.unsupportedCount!==candidates.filter(c=>!c.point).length);
  return {datasetHash,configHash:cfgHash,source:SOURCE,caseId:c.id,configuration:cold?"cold-standard":config.id,
    strategy:settings.strategy, model:settings.executionProfile??(config.multi?"legacy-reference":null),budgetMs:budget,
    depthLimit:p.depth[config.depth==="standard"?0:1],cache:cold?"cold":"warm",status:result?.status??"error",
    timedOut:result?.timedOut??null,cancelled:result?result.status==="cancelled":null,elapsedMs,firstVerifiedMs,proofMs,
    bestKnownLength:result?.comparison?.bestKnownLength??(valid.length?Math.min(...valid.map(x=>x.turns)):null),
    provenLength:proof,verified:valid.length>0,candidateCount:candidates.length,invalid:candidates.length-valid.length,
    comparable:config.multi?candidates.filter(c=>c.point).length:null,incomplete:config.multi?candidates.filter(c=>!c.point).length:null,
    nondominated:config.multi?nondominated.filter(Boolean).length:null,paretoAgreement,
    longerDeltas:config.multi&&proof!==null?candidates.flatMap((x,i)=>nondominated[i]&&x.turns>proof?[x.turns-proof]:[]):null,
    verificationMs:performance.now()-verifyStart,failure:failure??(countMismatch?"Archive count mismatch":null),
    candidates:candidates.map((x,i)=>({...x,nondominated:config.multi?nondominated[i]:null}))};
}

function sourceStatus() {
  const git=(...args:string[])=>execFileSync("git",args,{encoding:"utf8"}).trim();
  if(git("diff","--name-only",SOURCE,"--","src","pnpm-lock.yaml","package.json","next.config.ts").length)
    throw new Error("Production inputs differ from the required source");
  return {head:git("rev-parse","HEAD"),status:git("status","--short"), sourceUnchanged:true,
    runnerHash:sha(["run.ts","verify.ts","dataset.ts"].map(path=>readFileSync(ROOT+"/"+path,"utf8")).join("\0"))};
}
export function loadRecords(path:string) {
  if(!existsSync(path)) return [] as RecordRow[];
  const raw=readFileSync(path,"utf8");
  if(raw && !raw.endsWith("\n")) throw new Error("Incomplete record tail. Preserve file and remove only the unterminated line before resuming.");
  return raw.trim()?raw.trim().split("\n").map(x=>JSON.parse(x) as RecordRow):[];
}
const key=(row:Pick<RecordRow,"caseId"|"configuration">)=>row.caseId+"|"+row.configuration;
export function existing(rows:RecordRow[]) {
  const keys=new Set<string>();
  for(const row of rows) {
    if(row.datasetHash!==datasetHash||row.configHash!==cfgHash||row.source!==SOURCE||keys.has(key(row))) throw new Error("Record identity mismatch or duplicate record");
    keys.add(key(row));
  }
  return keys;
}
function main(mode:string) {
  if(mode==="single-cold") {
    const c=cases.find(c=>c.id===process.argv[3]);
    if(!c) throw new Error("Unknown cold case");
    console.log(bytes(measure(c,configurations[0],true)).trimEnd());return;
  }
  if(!["pilot","full","cold","oracle","supplement","B","A","paired"].includes(mode)) throw new Error("Unknown run mode");
  const directory=ROOT+(mode==="pilot"?"/pilot":"/results");
  mkdirSync(directory,{recursive:true});
  const source=sourceStatus();
  const path=directory+"/search.jsonl";
  const metadataPath=directory+"/run.json";
  const lockPath=directory+"/active.lock";
  const lock=openSync(lockPath,"wx");
  try {
    const record=loadRecords(path), completed=existing(record);
    const lockHash=sha(readFileSync("pnpm-lock.yaml"));
    const metadata={runId:sha(bytes([datasetHash,cfgHash,SOURCE,source.runnerHash,process.version,mode==="pilot"?"pilot":"main"])),source:SOURCE,
      sourceStatus:source,lockHash,configHash:cfgHash,datasetHash,node:process.version,os:platform(),release:release(),arch:arch(),
      cpu:cpus()[0]?.model,logicalCPUs:cpus().length,memoryBytes:totalmem(),startedAt:new Date().toISOString()};
    if(existsSync(metadataPath)){
      const previous=JSON.parse(readFileSync(metadataPath,"utf8"));
      for(const key of ["lockHash","source","datasetHash","configHash","node"] as const) if(previous[key]!==metadata[key]) throw new Error("Resume identity mismatch: "+key);
      if(previous.runId!==metadata.runId) {
        // v1's measured runner used the same slots at runtime, with an
        // un-narrowed TypeScript union. Only that specific revision is compatible.
        if(previous.sourceStatus.runnerHash!=="84d17ce552ded24313e314c7746dcc17313db4f3517e297a7f441c6e971ce140") {
          throw new Error("Resume tooling hash mismatch");
        }
        const receipts=directory+"/resume-tooling.jsonl";
        const accepted=existsSync(receipts)?readFileSync(receipts,"utf8").trim().split("\n").map(line=>JSON.parse(line)):[];
        if(accepted.length && !accepted.some(row=>row.runnerHash===source.runnerHash)) throw new Error("Resume tooling hash mismatch");
        if(!accepted.length) appendFileSync(receipts,bytes({runnerHash:source.runnerHash,previousRunnerHash:previous.sourceStatus.runnerHash,reason:"Type narrowing only; same branch for each registry context"}));
      }
    } else writeFileSync(metadataPath,bytes(metadata),{flag:"wx"});
    const a=(c:Case)=>mode!=="B"&&mode!=="paired" || manifest.multi.includes(c.id);
    const b=(c:Case)=>manifest.multi.includes(c.id);
    const tasks:[Case,Config,boolean][]=[];
    if(mode==="pilot") for(const c of cases.filter(c=>c.id.endsWith("near-goal-01"))) tasks.push([c,configurations[0],false],[c,configurations[5],false]);
    if(["A","full","paired"].includes(mode)) for(const c of cases.filter(c=>a(c)&&(mode!=="full"||b(c)))) for(const cfg of configurations.slice(0,2)) tasks.push([c,cfg,false]);
    if(["B","full","paired"].includes(mode)) for(const c of cases.filter(b)) for(const cfg of configurations.slice(2)) tasks.push([c,cfg,false]);
    if(["cold","full"].includes(mode)) for(const c of cases.filter(c=>manifest.cold.includes(c.id))) tasks.push([c,configurations[0],true]);
    if(["supplement","full"].includes(mode)) for(const c of readFileSync(ROOT+"/data/supplements.jsonl","utf8").trim().split("\n").map(line=>JSON.parse(line) as Case)) tasks.push([c,configurations[0],false]);
    if(mode==="full") for(const c of cases.filter(c=>!b(c))) for(const cfg of configurations.slice(0,2)) tasks.push([c,cfg,false]);
    let stopping=false;
    const stop=()=>{stopping=true;};
    process.once("SIGINT",stop); process.once("SIGTERM",stop);
    for(const [c,config,cold] of tasks){
      if(stopping) break;
      const k=key({caseId:c.id,configuration:cold?"cold-standard":config.id});
      if(completed.has(k)) continue;
      let row:RecordRow;
      if(cold){
        const before=performance.now();
        const child=spawnSync(process.execPath,[...process.execArgv,process.argv[1],"single-cold",c.id],{encoding:"utf8",maxBuffer:8*1024*1024});
        if(child.status!==0) throw new Error(child.stderr||"Cold child failed");
        row={...JSON.parse(child.stdout),processWallMs:performance.now()-before};
      }else row=measure(c,config);
      appendFileSync(path,bytes(row));completed.add(k);
      if(completed.size%12===0||row.failure||row.invalid) console.error(completed.size,k,row.status,row.failure,row.invalid);
    }
    if(mode==="oracle") {
      const oraclePath=directory+"/oracle.jsonl";
      const done=new Set(existsSync(oraclePath)?readFileSync(oraclePath,"utf8").trim().split("\n").filter(Boolean).map(line=>JSON.parse(line).caseId):[]);
      for(const c of cases.filter(c=>/near-goal-0[12]$/.test(c.id)&&!done.has(c.id))){
      const distance=oracle(c);
      const certificate=record.find(x=>x.caseId===c.id&&x.configuration==="A-standard")?.provenLength??null;
      appendFileSync(oraclePath,bytes({caseId:c.id,...distance,certificate,
        agreement:distance.distance===null||certificate===null?null:distance.distance===certificate}));
      }
    }
  } finally{closeSync(lock);unlinkSync(lockPath);}
}
if(process.argv[1]?.endsWith("/run.ts")) main(process.argv[2]??"pilot");
