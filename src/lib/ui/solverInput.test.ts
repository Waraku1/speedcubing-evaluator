import Cube from "cubejs";
import { describe, expect, it } from "vitest";
import { prepareCfopGoal } from "../cfop-solver/substep-goal";
import { canonicalPlaybackInput, selectFrame } from "../cfop-solver/substep-frame";
import { assertPhysicallySolvableCubeFaceletsV1 } from "../cube/cubeFaceletValidationV1";
import { SOLVED_STATE } from "../cube/moves";
import { GOALS, prepareGoal } from "../goal-search/registry";
import { absoluteColors, assertFixedFacelets, fixedFrame } from "../goal-search/physical";
import { SOLVER_EXAMPLES, exampleId, findExample, loadExample } from "./solverExamples";
import { canonicalFacelets, generateScramble, transferSolverInput } from "./solverInput";

describe("Solver input and verified examples", () => {
  const defaultFrame = { down: "D", front: "F", basis: "canonical" } as const;
  it("parses every token before applying it, and uses the existing wide aliases", () => {
    const original = { ...defaultFrame, facelets: new Cube().move("R").asString() };
    expect(() => generateScramble("R U bad F", original, "cfop")).toThrow(/Unsupported execution move/);
    expect(() => generateScramble("  ", original, "cfop")).toThrow();
    expect(original.facelets).toBe(new Cube().move("R").asString());
    const preview = generateScramble("  r M' x2\nU  ", original, "roux");
    expect(preview.notation).toBe("Rw M' x2 U");
    expect(preview.facelets).toBe(new Cube().move("r M' x2 U").asString());
  });

  it("makes a verified canonical CFOP copy while keeping the non-default target frame", () => {
    const request = { ...defaultFrame, front: "R" } as const;
    const preview = generateScramble("R U r M x", request, "cfop");
    expect(preview.facelets).not.toBe(preview.physical);
    expect(() => assertPhysicallySolvableCubeFaceletsV1(preview.facelets)).not.toThrow();
    const { frameColors } = selectFrame(preview.facelets, request.down, request.front);
    expect(frameColors.D).toBe("D");
    expect(frameColors.F).toBe("R");
    expect(preview.facelets).toBe(canonicalFacelets(preview.physical));
  });

  it("uses the declared held orientation and preserves displaced centers on fixed-to-fixed transfer", () => {
    const spatial = { down: "R", front: "F", basis: "spatial" } as const;
    const target = fixedFrame(spatial.down, spatial.front);
    const preview = generateScramble("M U M2", spatial, "roux");
    expect(preview.facelets).toBe(absoluteColors(new Cube().move("M U M2").asString(), target.colors));
    const held = { ...spatial, facelets: preview.facelets };
    expect(transferSolverInput(held, "zz")).toEqual(held);
    const copy = transferSolverInput(held, "cfop");
    expect(copy).toEqual({ ...held, facelets: canonicalPlaybackInput(held.facelets, fixedFrame("D", "F").colors), basis: "canonical" });
    expect(held.facelets).toBe(preview.facelets);
    expect(() => transferSolverInput({ ...held, facelets: "N".repeat(54) }, "cfop")).toThrow();
  });

  it.each(SOLVER_EXAMPLES)("$label configures a valid incomplete goal without a result", example => {
    expect(findExample(exampleId(example))).toBe(example);
    const loaded = loadExample(example);
    expect(loaded).not.toHaveProperty("candidates");
    if (loaded.method === "cfop") {
      const goal = prepareCfopGoal(loaded);
      expect(goal.meets(goal.state)).toBe(false);
    } else {
      const goal = prepareGoal({ ...loaded, goal: { method: loaded.method, id: loaded.stage, version: 1 }, slot: null });
      expect(goal.ready).toBe(true);
      expect(goal.meets(goal.state)).toBe(false);
    }
  });

  it("preserves the exact Beyond Shortest settings", () => {
    expect(loadExample(SOLVER_EXAMPLES[0])).toMatchObject({ method: "cfop", stage: "f2l", slot: "FR", strategy: "multi-objective",
      down: "D", front: "F", depth: "standard", extra: 2, model: "legacy", slices: true, sliceDemand: false, scramble: "R U R' U2 R U R'" });
    expect(SOLVER_EXAMPLES[1]).toMatchObject({ model: "v2.1", stage: "oll" });
  });

  it("requires target centers for every standard ZZ goal and keeps Roux LSE available", () => {
    const displaced = new Cube({ ...new Cube().toJSON(), center: new Cube().move("M2").toJSON().center }).asString();
    assertFixedFacelets(displaced);
    for (const { method, id, version } of GOALS.filter(goal => goal.method === "zz")) {
      const input = { goal: { method, id, version }, facelets: displaced, basis: "spatial", down: "D", front: "F",
        slot: id === "zz-f2l" ? "FR" : null } as const;
      const goal = prepareGoal(input);
      expect(goal.state).toBe(displaced);
      expect(goal.blocked).toMatch(/centers in their target positions/);
      expect(prepareGoal({ ...input, facelets: SOLVED_STATE }).ready).toBe(true);
    }
    const lse = loadExample(SOLVER_EXAMPLES[2]);
    expect(prepareGoal({ ...lse, goal: { method: "roux", id: "lse", version: 1 }, slot: null }).ready).toBe(true);
  });
});
