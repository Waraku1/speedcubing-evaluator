import { writeFileSync } from "node:fs";
import { stages, makeCase, ROOT, jsonl, type Case } from "./dataset";
import { oracle } from "./verify";
import { measure, configurations } from "./run";

const fixtures: Case[] = [
  makeCase(stages[0], "L' U L", "oracle-cfop-fl", "supplement", "D", "F", "FL"),
  ...[stages[2],stages[11]].flatMap(goal=>["U","U2"].map((witness,i)=>
    makeCase(goal,witness,`oracle-${goal.method}-${i+1}`,"supplement"))),
];
const rows = fixtures.map(c=>{
  const independent=oracle(c);
  const measurement=measure(c,configurations[0]);
  return {case:c,...independent,certificate:measurement.provenLength,
    agreement:independent.distance===null||measurement.provenLength===null?null:independent.distance===measurement.provenLength,
    verified:measurement.verified,invalid:measurement.invalid};
});
writeFileSync(ROOT+"/results/oracle-supplement.jsonl",jsonl(rows));
