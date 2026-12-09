import Cube from "cubejs";
import { pathToFileURL } from "node:url";
import { parseExecutionAlgorithm } from "../src/lib/cube/executionNotation";
import { prepareGoal, verifyGoalReplay, type GoalId, type Method } from "../src/lib/goal-search/registry";
import { searchGoal, type GoalRequest } from "../src/lib/goal-search/search";
import { centerKey } from "../src/lib/goal-search/physical";

export const FIXTURES = [
  ["roux", "first-block", "L U L' F2"], ["roux", "second-block", "r"],
  ["roux", "cmll", "R U R' U R U2 R'"], ["roux", "lse", "M U M2"],
  ["zz", "eo", "F R"], ["zz", "eocross", "F R"],
  ["zz", "zz-f2l", "R U R'"], ["zz", "ocll", "R U R' U R U2 R'"],
  ["zz", "zz-pll", "R U' R U R U R U' R' U' R2 U"],
] as const;

export function fixture([method, id, scramble]: readonly [Method, GoalId, string]): GoalRequest {
  return { goal: { method, id, version: 1 }, facelets: new Cube().move(scramble).asString(), basis: "spatial",
    down: "D", front: "F", slot: id === "zz-f2l" ? "FR" : null, depth: "standard" };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const matching = process.argv[2] ? FIXTURES.filter(([, stage]) => stage === process.argv[2]) : FIXTURES;
  if (!matching.length) throw new Error("Unknown fixture stage.");
  for (const row of matching) {
    const request = fixture(row);
    const goal = prepareGoal(request);
    if (!goal.ready || goal.meets(goal.state)) throw new Error(`Invalid fixture for ${goal.descriptor.id}`);
    const attempts = ["cold Standard", "warm Standard", "warm Deep"].map((name, index) => {
      const result = searchGoal({ ...request, depth: index === 2 ? "deep" : "standard" });
      const algorithm = result.candidates[0]?.algorithm;
      const terminal = algorithm && verifyGoalReplay(goal, parseExecutionAlgorithm(algorithm)).terminal;
      return { name, ms: Math.round(result.elapsedMs * 10) / 10, status: result.status, proof: result.provenLength,
        algorithm, verified: Boolean(terminal), centers: terminal && [centerKey(goal.state), centerKey(terminal)] };
    });
    console.log(JSON.stringify({ method: request.goal.method, stage: request.goal.id, scramble: row[2], attempts }));
  }
}
