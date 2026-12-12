import { CUBE_DRAFT_FACES_V1, type CubeDraftTokenV1, type CubeDraftV1 } from "../ui/cubeDraftV1";
import { aggregateScannerSamplesV1 } from "./scannerAggregationV1";
import { SCAN_POSE_V1, type CanonicalPoseCaptureV1, type ScanPoseNumberV1 } from "./scanPoseV1";

export const AUTOMATIC_CAPTURE_SAMPLES = 3;
const lifetimeMs = 6_000;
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
  const faces: Partial<Record<(typeof CUBE_DRAFT_FACES_V1)[number], readonly CubeDraftTokenV1[]>> = {};
  if (!samples.length) return faces;
  const aggregated = aggregateScannerSamplesV1(samples.map(({colors}) => colors.map((token,index) =>
    colors[Math.floor(index / 9) * 9 + 4] === SCAN_POSE_V1[pose][Math.floor(index / 9)].targetFace ? token : "N")));
  SCAN_POSE_V1[pose].forEach((mapping,index) => {
    const offset = index * 9;
    if (aggregated[offset + 4] !== mapping.targetFace) return;
    faces[mapping.targetFace] = mapping.sourceIndexes.map(source => aggregated[offset + source]);
  });
  return faces;
}

export function reviewCapture(poses: Partial<Record<ScanPoseNumberV1, CanonicalPoseCaptureV1<CubeDraftTokenV1>>>): CubeDraftV1 {
  return CUBE_DRAFT_FACES_V1.flatMap(face => {
    const observed = poses[1]?.[face] ?? poses[2]?.[face];
    return observed ? [...observed] : Array.from({length:9}, (_,index) => index === 4 ? face : "N");
  });
}
