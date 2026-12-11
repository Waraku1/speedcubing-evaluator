import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { buildCandidate, sortCandidates } from "@/app/solver/cfop-playback";
import { classifyCfopCase } from "@/lib/cfop-cases/recognition";
import { ALL_F2L_SLOTS, isF2LSolved } from "@/lib/cfop-solver/detection";
import { rotateAlgorithmForSlot } from "@/lib/cfop-solver/f2l-cases";
import { replayExecution } from "@/lib/cfop-solver/substep-frame";
import { CUBE_FACES, parseExecutionAlgorithm, parseExecutionMove, toCubeJsMove } from "@/lib/cube/executionNotation";
import { SOLVED_STATE, type Move } from "@/lib/cube/moves";
import { assertFixedFacelets, fixedFrame } from "@/lib/goal-search/physical";
import { coloredStickers, spatialTurn } from "@/lib/ui/spatialPlayback";
import { translate } from "@/lib/i18n/messages";

const auf = ["", "U", "U2", "U'"] as const;
const four = [0, 1, 2, 3];

function permutations(values: readonly number[]): number[][] {
  if (!values.length) return [[]];
  return values.flatMap((value, index) => permutations(values.filter((_, i) => i !== index)).map(rest => [value, ...rest]));
}
function parity(order: readonly number[]) {
  return order.reduce((total, value, index) => total + order.slice(index + 1).filter(other => value > other).length, 0) % 2;
}
function swap(array: number[], a: number, b: number) {
  [array[a], array[b]] = [array[b], array[a]];
}

describe("CFOP case recognition v1", () => {
  it("covers all 216 orientation states independently of PLL and U setup", () => {
    const seen = new Set<string>();
    let count = 0;
    for (let flips = 0; flips < 8; flips++) for (let twists = 0; twists < 27; twists++) {
      const cube = new Cube().toJSON();
      const edges = [flips & 1, (flips >> 1) & 1, (flips >> 2) & 1];
      const corners = [twists % 3, Math.floor(twists / 3) % 3, Math.floor(twists / 9)];
      cube.eo.splice(0, 4, ...edges, (edges[0] + edges[1] + edges[2]) % 2);
      cube.co.splice(0, 4, ...corners, (6 - corners[0] - corners[1] - corners[2]) % 3);
      const state = new Cube(cube).asString();
      const classification = classifyCfopCase(state, "oll");
      expect(classification.kind).toMatch(/^(named|skip)$/);
      seen.add(JSON.stringify(classification));
      count++;
      swap(cube.cp, 0, 1);
      swap(cube.ep, 1, 2);
      for (const setup of auf) {
        expect(classifyCfopCase(new Cube(cube).move(setup).asString(), "oll")).toEqual(classification);
      }
    }
    expect(count).toBe(216);
    expect(seen.size).toBe(58);
    expect(classifyCfopCase(new Cube().move("R U2 R' U' R U' R'").asString(), "oll")).toEqual({ kind: "named", phase: "OLL", name: "27 — Sune" });
  });

  it("covers all 288 PLL states, distinguishes mirrored names and classifies AUF separately", () => {
    const names = new Set<string>();
    const orders = permutations(four);
    const counts = { auf: 0, skip: 0, named: 0 };
    for (const corners of orders) for (const edges of orders) {
      if (parity(corners) !== parity(edges)) continue;
      const cube = new Cube().toJSON();
      cube.cp.splice(0, 4, ...corners);
      cube.ep.splice(0, 4, ...edges);
      const result = classifyCfopCase(new Cube(cube).asString(), "pll");
      if (result.kind === "named") { names.add(result.name); counts.named++; }
      else if (result.kind === "auf" || result.kind === "skip") counts[result.kind]++;
      else throw new Error("legal PLL was not classified");
    }
    expect(counts).toEqual({ auf: 3, skip: 1, named: 284 });
    expect([...names].sort()).toEqual("Aa Ab E F Ga Gb Gc Gd H Ja Jb Na Nb Ra Rb T Ua Ub V Y Z".split(" "));
    for (const [notation, name] of [["M2 U M2 U2 M2 U M2", "H"], ["M2 U M2 U M' U2 M2 U2 M'", "Z"]]) {
      for (const setup of auf) expect(classifyCfopCase(new Cube().move(`${notation} ${setup}`).asString(), "pll")).toEqual({ kind: "named", phase: "PLL", name });
    }
  });

  it("classifies all 41 AES F2L cases in every slot and each U setup", () => {
    const targetCorners = [4, 5, 7, 6];
    const targetEdges = [8, 9, 11, 10];
    for (const [index, slot] of ALL_F2L_SLOTS.entries()) {
      const c = targetCorners[index], e = targetEdges[index];
      const seen = new Set<number>();
      for (const corner of [...four, c]) for (const edge of [...four, e])
        for (const twist of [0, 1, 2]) for (const flip of [0, 1]) {
          const cube = new Cube().toJSON();
          if (corner !== c) swap(cube.cp, corner, c);
          if (edge !== e) swap(cube.ep, edge, e);
          if ((corner === c) !== (edge === e)) {
            const [a,b] = four.filter(pos => pos !== edge);
            swap(cube.ep, a, b);
          }
          cube.co[corner] = twist;
          cube.co[four.find(pos => pos !== corner)!] = (3 - twist) % 3;
          cube.eo[edge] = flip;
          cube.eo[four.find(pos => pos !== edge)!] = flip;
          const state = new Cube(cube).asString();
          assertFixedFacelets(state);
          const result = classifyCfopCase(state, "f2l", slot);
          if (result.kind === "f2l") seen.add(result.number);
          else expect(result.kind).toBe("skip");
          for (const setup of auf) {
            const rotated = classifyCfopCase(new Cube(cube).move(setup).asString(), "f2l", slot);
            expect(rotated.kind === "f2l" ? rotated.number : rotated.kind).toBe(result.kind === "f2l" ? result.number : result.kind);
          }
        }
      expect([...seen].sort((a,b) => a-b)).toEqual(Array.from({length:41}, (_, n) => n+1));
    }
    const cube = new Cube().toJSON();
    swap(cube.cp, 4, 5); swap(cube.ep, 8, 9);
    expect(classifyCfopCase(new Cube(cube).asString(), "f2l")).toEqual({kind:"extraction", corner:"DFL", edge:"FL"});
  });
});

describe("verified physical playback", () => {
  it("maps all 54 notation tokens to exact sticker geometry and uses frame colors on arbitrary displaced states", () => {
    const moves = [...CUBE_FACES, "M", "E", "S", ...CUBE_FACES.map(face => face + "w"), "x", "y", "z"]
      .flatMap(family => ["", "'", "2"].map(suffix => parseExecutionMove(family + suffix)));
    const initial = new Cube().move("M U M2 f x").asString();
    const { colors } = fixedFrame("F", "U");
    const { playback } = replayExecution(initial, moves);
    const cube = Cube.fromString(initial);
    expect(playback[0]).toBe(initial);
    for (const [index, move] of moves.entries()) {
      expect(spatialTurn(move)).not.toBeNull();
      cube.move(toCubeJsMove(move));
      const expected = cube.asString();
      expect(playback[index + 1]).toBe(expected);
      expect(coloredStickers(playback[index + 1], colors).map(row => row.token).join("")).toBe(
        Array.from(expected, token => colors[token as keyof typeof colors]).join(""));
    }
  });

  it("preserves slot order, skipped phases, notation and exact partial endpoints", () => {
    const fr = ["R", "U", "R'"] as const;
    const br = rotateAlgorithmForSlot(fr, "BR");
    const solution = [...br, ...fr];
    const inverse = solution.toReversed().map(move => move.endsWith("'") ? move[0] : move + "'").join(" ");
    const state = new Cube().move(inverse).asString();
    const candidate = buildCandidate(state, "pll", {
      ordinal: 2, strategy: "F2L_FIRST_SLOT", solution: { moves: solution },
      phases: { cross: { moves: [] }, f2l: {
        moves: solution, solvedOrder: ["BR", "FR"], stages: [{ slot: "FR", moves: fr }, { slot: "BR", moves: br }],
      }, oll: { moves: [] }, pll: { moves: [] } },
    });
    const segments = candidate.segments;
    expect(segments.filter(row => row.phase === "f2l").map(row => [row.slot, row.start, row.end])).toEqual([
      ["FL", 0, 0], ["BL", 0, 0], ["BR", 0, 3], ["FR", 3, 6],
    ]);
    expect(segments.slice(-2).map(row => row.classification?.kind)).toEqual(["skip", "skip"]);
    expect(segments.flatMap(row => row.moves)).toEqual(solution);
    for (const row of segments) {
      expect(row.stateBefore).toBe(candidate.playback[row.start]);
      expect(row.stateAfter).toBe(new Cube().move(inverse).move(solution.slice(0,row.end).join(" ")).asString());
    }
    expect(candidate.finalState).toBe(SOLVED_STATE);
    const partial = buildCandidate(state, "cross");
    expect(partial.finalState).toBe(state);
    expect(isF2LSolved(partial.finalState).solved).toBe(false);
  });

  it("separates real AUF and ranks candidates by HTM, QTM and stable notation identity", () => {
    function finish(ordinal: number, moves: readonly Move[]) {
      return buildCandidate(new Cube().move("U").asString(), "pll", {
        ordinal, strategy: "DEFAULT", solution: { moves }, phases: {
          cross: { moves: [] }, f2l: { moves: [], stages: [], solvedOrder: [] }, oll: { moves: [] }, pll: { moves },
        },
      });
    }
    const long = finish(1, ["U", "U2"]);
    const short = finish(2, ["U'"]);
    expect(short.segments.at(-1)).toMatchObject({ phase: "auf", start: 0, end: 1, classification: { kind: "auf" } });
    expect(sortCandidates([long, short], "preferred").map(row => row.ordinal)).toEqual([2,1]);
    expect(sortCandidates([long, short], "generation").map(row => row.ordinal)).toEqual([1,2]);
  });
});

it("formats bilingual interpolations without translating notation", () => {
  expect(translate("en", "solve.intermediate", { index: 1000, case: "OLL 27 — Sune" })).toBe("After move 1,000 · OLL 27 — Sune");
  expect(parseExecutionAlgorithm("M' Rw2 y")).toEqual(["M'", "Rw2", "y"]);
});
