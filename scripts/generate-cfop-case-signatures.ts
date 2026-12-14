/** Build recognition signatures, using locally downloaded J Perm OLL and PLL data files. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Cube from "cubejs";
import { ollSignature, pllSignature } from "../src/lib/cfop-cases/signature";
import { isF2LSolved, isOLLSolved } from "../src/lib/cfop-solver/detection";
import { replayExecution } from "../src/lib/cfop-solver/substep-frame";
import { invertExecutionMove, parseExecutionAlgorithm, toCubeJsMove, type CubeFace } from "../src/lib/cube/executionNotation";
import { SOLVED_STATE } from "../src/lib/cube/moves";
import { assertFixedFacelets, fixedFrame } from "../src/lib/goal-search/physical";

function registry(kind: "oll" | "pll", path: string) {
  const source = readFileSync(path, "utf8");
  // Extract factual labels and notation from data records without executing the script.
  const rows = source.matchAll(/\{name:(\d+|"[^"]+"),alg:(\[(?:"[^"]*",?)+\])/g);
  const result: Record<string, string> = {};
  for (const [, inputName, inputAlgorithms] of rows) {
    const name = String(JSON.parse(inputName));
    const keys = new Set<string>();
    for (const algorithm of JSON.parse(inputAlgorithms) as string[]) {
      let moves;
      try { moves = parseExecutionAlgorithm(algorithm.replace(/[()]/g, "").replace(/2'/g, "2").replace(/3(?=\s|$)/g, "'")); }
      catch { continue; }
      const inverse = moves.toReversed().map(invertExecutionMove);
      const centers = new Cube().move(moves.map(toCubeJsMove).join(" ")).asString();
      const finish = new Cube().move(fixedFrame(centers[31] as CubeFace, centers[22] as CubeFace).setup);
      const terminal = finish.asString();
      const state = finish.move(inverse.map(toCubeJsMove).join(" ")).asString();
      assert.equal(replayExecution(terminal, inverse).playback.at(-1), state);
      assert.equal(replayExecution(state, moves).playback.at(-1), terminal);
      assertFixedFacelets(state);
      if (!isF2LSolved(state).solved || (kind === "pll" && !isOLLSolved(state))) continue;
      const signature = kind === "oll" ? ollSignature(state) : pllSignature(state);
      assert.notEqual(signature, kind === "oll" ? ollSignature(SOLVED_STATE) : pllSignature(SOLVED_STATE));
      keys.add(signature);
    }
    assert.equal(keys.size, 1, `${kind} ${name}: reference algorithms disagree or are unavailable`);
    const [key] = keys;
    assert(!result[key], `${kind} ${name} collides with ${result[key]}`);
    result[key] = name;
  }
  assert.equal(Object.keys(result).length, kind === "oll" ? 57 : 21);
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b, "en")));
}

const [, , oll, pll] = process.argv;
assert(oll && pll, "Pass local paths to J Perm's oll.js and pll.js.");
process.stdout.write(JSON.stringify({ oll: registry("oll", oll), pll: registry("pll", pll) }, null, 2) + "\n");
