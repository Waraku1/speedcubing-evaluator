import Cube from "cubejs";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { prepareCfopGoal } from "../../src/lib/cfop-solver/substep-goal";
import { GOALS, prepareGoal } from "../../src/lib/goal-search/registry";
import { parseExecutionAlgorithm, invertExecutionMove, toCubeJsMove, type CubeFace } from "../../src/lib/cube/executionNotation";
import type { F2LSlot } from "../../src/lib/cfop-solver/detection";
import { absoluteColors, fixedFrame } from "../../src/lib/goal-search/physical";

export const ID = "aes-benchmark-dataset-v1";
export const SEED = 20261209;
export const SOURCE = "fc85fd7310ab9994e019ef32f5fba31de35213f8";
export const ROOT = "benchmark/aes-v1";
export const STRATA = ["near-goal", "intermediate", "complex"] as const;
const cfop = ["f2l", "oll", "pll"] as const;
export const stages = [...cfop.map(id => ({ method: "cfop" as const, id, version: 1 as const })),
  ...GOALS.map(({ method, id, version }) => ({ method, id, version }))];
export type Goal = typeof stages[number];
export type Case = {
  id: string; generator: typeof ID; seed: number; goal: Goal; stratum: typeof STRATA[number] | "supplement";
  witness: string; facelets: string; basis: "canonical" | "spatial"; down: CubeFace; front: CubeFace;
  slot: F2LSlot | null; alphabet: readonly string[]; coordinate: string; metric: string;
  physicalValidity: true; prerequisites: true; incomplete: true;
};
export const bytes = (value: unknown) => JSON.stringify(value) + "\n";
export const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
export const jsonl = (rows: readonly unknown[]) => rows.map(bytes).join("");

export function context(c: Pick<Case,"goal"|"facelets"|"basis"|"down"|"front"|"slot">) {
  if (c.goal.method === "cfop") {
    const p = prepareCfopGoal({ ...c, stage: c.goal.id, slot: c.slot ?? "FR", slices: true });
    return { ...p, ready: true, frame: { down:c.down, front:c.front, colors:p.frameColors },
      coordinate: "center-normalized-v1", metric: "unit-htm-v1", depth: [13,16] as const };
  }
  const p = prepareGoal({ ...c, goal: c.goal });
  return { ...p, alphabet:p.descriptor.allowed, coordinate:p.descriptor.coordinate, metric:p.descriptor.cost, depth:p.descriptor.depth };
}

const family = (faces: string) => faces.split(" ").flatMap(face => [face,face+"'",face+"2"]);
const OUTER = family("U D R L F B");
const U = ["", "U", "U'", "U2"];
const inverses = (alg: string) => parseExecutionAlgorithm(alg).reverse().map(invertExecutionMove).join(" ");
const paired = (list: string[]) => list.flatMap(alg => [alg,inverses(alg)]);
const RUL = paired(["R U R'", "R U2 R'", "L' U L", "L' U2 L", "L U L'", "R' U R"]);
const corners = paired(["R U R' U R U2 R'", "L' U' L U' L' U2 L", "R U2 R2 U' R2 U' R2 U2 R"]);
const last = paired(["R U' R U R U R U' R' U' R2", "L' U L' U' L' U' L' U L U L2"]);
const cfopLast = [...last,...paired(["R U R' U' R' F R2 U' R' U' R U R' F'", "M2 U M2 U2 M2 U M2"])];
export const recipes: Record<string,{pool:readonly string[]; lengths:readonly number[]; macros?:true}> = {
  "cfop-f2l": {pool:RUL,lengths:[1,3,6],macros:true},
  "cfop-oll": {pool:[...corners,...paired(["F R U R' U' F'","F U R U' R' F'"])],lengths:[1,2,4],macros:true},
  "cfop-pll": {pool:cfopLast,lengths:[1,2,4],macros:true},
  "roux-first-block": {pool:OUTER,lengths:[2,7,16]},
  "roux-second-block": {pool:family("U R M Rw"),lengths:[2,6,12]},
  "roux-cmll": {pool:corners,lengths:[1,2,4],macros:true},
  "roux-lse": {pool:family("M U"),lengths:[3,8,17]},
  "zz-eo": {pool:OUTER,lengths:[2,8,18]},
  "zz-eocross": {pool:OUTER,lengths:[2,8,18]},
  "zz-zz-f2l": {pool:RUL,lengths:[1,3,6],macros:true},
  "zz-ocll": {pool:corners,lengths:[1,2,4],macros:true},
  "zz-zz-pll": {pool:last,lengths:[1,3,6],macros:true},
};
export function sampler(seed = SEED) {
  let state = seed >>> 0;
  return (n: number) => {
    const limit = Math.floor(2**32 / n) * n;
    do {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5; state >>>= 0;
    } while (state >= limit);
    return state % n;
  };
}
export function makeCase(goal: Goal, witness: string, id: string, stratum: Case["stratum"],
  down: CubeFace = "D", front: CubeFace = "F", slot: F2LSlot | null = goal.id.endsWith("f2l") ? "FR" : null): Case {
  const cube = new Cube().move(parseExecutionAlgorithm(witness).map(toCubeJsMove).join(" "));
  const basis = goal.method === "cfop" ? "canonical" : "spatial";
  if (basis === "canonical") cube.move(cube.upright());
  const input = { goal, facelets:basis==="spatial"?absoluteColors(cube.asString(),fixedFrame(down,front).colors):cube.asString(), basis,down,front,slot } as const;
  const ctx = context(input);
  if (!ctx.ready || ctx.meets(ctx.state)) throw new Error("Prerequisite unmet or goal already complete");
  return { id,generator:ID,seed:SEED,...input,stratum,witness,alphabet:ctx.alphabet,
    coordinate:ctx.coordinate,metric:ctx.metric,physicalValidity:true,prerequisites:true,incomplete:true };
}
export function acceptUnique(seen:Set<string>, facelets:string) {
  if (seen.has(facelets)) return false;
  seen.add(facelets);
  return true;
}
export function generate() {
  const sample = sampler();
  const cases: Case[] = [];
  const rejected: Record<string,number> = {};
  for (const goal of stages) {
    const key = goal.method+"-"+goal.id;
    const recipe = recipes[key];
    const seen = new Set<string>();
    for (const [index,stratum] of STRATA.entries()) {
      let accepted = 0;
      const group = key+"-"+stratum;
      rejected[group] = 0;
      for (let attempt=0; attempt<10000 && accepted<8; attempt++) {
        const words: string[] = [];
        if (recipe.macros) words.push(U[sample(U.length)]);
        for (let move=0; move<recipe.lengths[index]; move++) {
          words.push(recipe.pool[sample(recipe.pool.length)]);
          if (recipe.macros) words.push(U[sample(U.length)]);
        }
        const witness = words.filter(Boolean).join(" ");
        let row:Case;
        try { row = makeCase(goal,witness,group+"-"+String(accepted+1).padStart(2,"0"),stratum); }
        catch { rejected[group]++; continue; }
        if (!acceptUnique(seen,row.facelets)) { rejected[group]++; continue; }
        cases.push(row); accepted++;
      }
      if (accepted!==8) throw new Error("Could not fill "+group+" under frozen recipe");
    }
  }
  const supplementary = [
    makeCase(stages[0],"L' U L","cfop-fl","supplement","D","F","FL"),
    makeCase(stages[2],"U","cfop-nondefault","supplement","D","R"),
    makeCase(stages[9],"L' U L","zz-fl","supplement","D","F","FL"),
    makeCase(stages[6],"M U M2","roux-nondefault","supplement","B","D"),
  ];
  const dataset = jsonl(cases);
  const supplements = jsonl(supplementary);
  const manifest = bytes({id:ID, seed:SEED, source:SOURCE, datasetHash:sha(dataset), supplementaryHash:sha(supplements),
    count:cases.length, recipes, rejected, multi:cases.filter(c=>/-(01|02)$/.test(c.id)).map(c=>c.id),
    cold:cases.filter(c=>c.id.endsWith("-01")).map(c=>c.id)});
  return {cases,dataset,supplements,manifest};
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const first=generate(), repeat=generate();
  for (const key of ["dataset","supplements","manifest"] as const) if (first[key]!==repeat[key]) throw new Error("Nondeterministic "+key);
  mkdirSync(ROOT+"/data",{recursive:true});
  for (const key of ["dataset","supplements","manifest"] as const) writeFileSync(ROOT+"/data/"+key+(key==="manifest"?".json":".jsonl"),first[key]);
  writeFileSync(ROOT+"/data/SHA256SUMS",["dataset","supplements","manifest"].map(key=>{
    const name=key as "dataset"|"supplements"|"manifest";
    return sha(first[name])+"  "+key+(key==="manifest"?".json":".jsonl");
  }).join("\n")+"\n");
}
