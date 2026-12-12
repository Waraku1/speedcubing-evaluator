import {describe, expect, it} from "vitest";
import { CUBE_FACES } from "@/lib/cube/executionNotation";
import {adjacentFaceCenters} from "@/lib/ui/spatialPlayback";
import {compareKnown, preferenceScores} from "@/lib/ui/preferenceRanking";
import {AUTOMATIC_CAPTURE_SAMPLES,capturePose,observePose,recentPoseSamples,reviewCapture} from "@/lib/detect/scannerCaptureV1";
import {SCAN_POSE_V1} from "@/lib/detect/scanPoseV1";
import type {CubeDraftTokenV1} from "@/lib/ui/cubeDraftV1";
import {scannerReturnPath} from "@/lib/ui/scannerReturn";
import type {ComparisonPoint} from "@/lib/cfop-solver/substep-pareto";

describe("AES-10 product geometry and Scanner capture", () => {
  it("derives all outside-view center neighbors from sticker geometry", () => {
    expect(CUBE_FACES.map(face =>
      Object.values(adjacentFaceCenters(face)).join(""))).toEqual(["BRFL","UBDF","URDL","FRBL","UFDB","ULDR"]);
  });
  it("keeps the asymmetric physical mapping for both poses and all six faces", () => {
    const raw = (centers: CubeDraftTokenV1[]) => centers.flatMap(center =>
      ["U","R","F","D",center,"L","B","N","F"] as CubeDraftTokenV1[]);
    for (const pose of [1,2] as const) {
      const colors = raw(SCAN_POSE_V1[pose].map(face => face.targetFace));
      expect(observePose(pose,colors)).toBe("accepted");
      const mapped = capturePose(pose,[{at:1,colors}]);
      const expected = pose === 1 ? ["FNBLUDFRU","URFDRLBNF","URFDBLBNF"] :
        ["BDUNDRFLF","FNBLFDFRU","FNBLLDFRU"];
      expect(Object.values(mapped).map(face => face.join(""))).toEqual(expected);
    }
  });
  it("accepts three recent samples, preserves strict majority and leaves missing faces unknown", () => {
    const colors = [...Array(9).fill("U"),...Array(9).fill("R"),...Array(9).fill("B")] as CubeDraftTokenV1[];
    const changed = [...colors]; changed[0] = "N";
    const mismatch = [...colors]; mismatch[4] = "D";
    expect(AUTOMATIC_CAPTURE_SAMPLES).toBe(3);
    expect(observePose(1,mismatch)).toBe("centerMismatch");
    expect(recentPoseSamples([{at:0,colors},{at:4_000,colors:changed}],7_000)).toHaveLength(1);
    const one = capturePose(1,[{at:2,colors}]);
    const two = capturePose(1,[{at:2,colors},{at:3,colors:changed}]);
    expect(one.U?.[8]).toBe("U");
    expect(two.U?.[8]).toBe("N");
    expect(reviewCapture({1:one}).filter(token => token === "N")).toHaveLength(24);
    expect(reviewCapture({}).filter(token => token === "N")).toHaveLength(48);
  });
  it("bounds Scanner destinations", () => {
    expect(scannerReturnPath("https://example.com/")).toBe("/solver");
    expect(scannerReturnPath("a5fec359-e30d-4dc7-bb2f-8efc559bc36b")).toBe("/solver?scan=a5fec359-e30d-4dc7-bb2f-8efc559bc36b");
  });
});

describe("AES-10 preference ranking", () => {
  const a:ComparisonPoint = {identity:"model-a",objectives:[2,4,3,4,0]};
  const b:ComparisonPoint = {identity:"model-a",objectives:[4,1,3,4,0]};
  const foreign:ComparisonPoint = {identity:"model-b",objectives:[0,0,0,0,0]};
  it("normalizes weights and constant channels and excludes incomplete or incompatible rows", () => {
    const result = preferenceScores([a,b,foreign,null], point => point,[4,1,3,1,1])!;
    expect(result.weights).toEqual([.4,.1,.3,.1,.1]);
    expect(result.scores.get(a)).toBeCloseTo(.1);
    expect(result.scores.get(b)).toBeCloseTo(.4);
    expect(result.scores.has(foreign)).toBe(false);
    expect(result.scores.has(null)).toBe(false);
    expect(preferenceScores([a], point => point,[0,0,0,0,0])).toBeNull();
    expect(preferenceScores([a], point => point,[1,-1,1,1,1])).toBeNull();
  });
  it("keeps unknown observations after known metrics in both directions", () => {
    expect([null,2,1].sort((a,b) => compareKnown(a,b,false))).toEqual([1,2,null]);
    expect([null,2,1].sort((a,b) => compareKnown(a,b,true))).toEqual([2,1,null]);
  });
});
