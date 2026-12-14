import { CUBE_DRAFT_FACES_V1, type CubeDraftTokenV1, type CubeDraftV1 } from "../ui/cubeDraftV1";
import { aggregateScannerSamplesV1 } from "./scannerAggregationV1";
import { validateAndMapPoseCaptureV1, SCAN_POSE_V1, type CanonicalPoseCaptureV1, type ScanPoseNumberV1 } from "./scanPoseV1";

export const AUTOMATIC_CAPTURE_SAMPLES = 3;
export const lifetimeMs = 6_000;
export type ScanSample = { at: number; colors: readonly CubeDraftTokenV1[] };

export function observePose(pose: ScanPoseNumberV1, colors: readonly CubeDraftTokenV1[]) {
  const centers = SCAN_POSE_V1[pose].map((mapping,index) => ({actual:colors[index * 9 + 4], expected:mapping.targetFace}));
  if (centers.some(({actual,expected}) => actual !== "N" && actual !== expected)) return "centerMismatch";
  if (centers.filter(center => center.actual === center.expected).length < 2) return "colorUncertain";
  return "accepted";
}

export function recentPoseSamples(samples: readonly ScanSample[], now: number) {
  return samples.filter(sample => now - sample.at <= lifetimeMs).slice(-AUTOMATIC_CAPTURE_SAMPLES);
}

export function capturePose(pose: ScanPoseNumberV1, samples: readonly ScanSample[]) {
  const raw = samples.length ? aggregateScannerSamplesV1(samples.map(sample => sample.colors))
    : Array<CubeDraftTokenV1>(27).fill("N");
  const result = validateAndMapPoseCaptureV1(pose, {top: raw.slice(0,9), left: raw.slice(9,18), right: raw.slice(18)});
  if (!result.ok) throw new Error(result.reason);
  return result.faces;
}

export type RecognizedSnapshot = Readonly<{
  pose: ScanPoseNumberV1;
  generation: number;
  epoch: number;
  frame: number;
  at: number;
  faces: CanonicalPoseCaptureV1<CubeDraftTokenV1>;
  observedCenters: string;
  mismatch: boolean;
}>;

export function reviewCapture(poses: Partial<Record<ScanPoseNumberV1, CanonicalPoseCaptureV1<CubeDraftTokenV1>>>): CubeDraftV1 {
  return CUBE_DRAFT_FACES_V1.flatMap(face => {
    const observed = poses[1]?.[face] ?? poses[2]?.[face];
    return observed ? [...observed] : Array.from({length:9}, (_,index) => index === 4 ? face : "N");
  });
}
