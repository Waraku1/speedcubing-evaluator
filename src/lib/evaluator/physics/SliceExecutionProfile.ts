import type { SliceFace } from "../transition/ExecutionMove";
import type { ActionDemand } from "./ActionDemand";

export type SliceExecutionProfile = Readonly<{
  version: string;
  loads: Readonly<Record<SliceFace, Readonly<ActionDemand>>>;
}>;

/**
 * Experimental reference hypotheses borrowed from the R/B/F profiles.
 * Each row applies once per action for all suffixes in this version.
 */
export const EXPERIMENTAL_SLICE_PROFILE_V1: SliceExecutionProfile = {
  version: "slice-demand-v1",
  loads: {
    M: { fingerLoad: 1.0, gripLoad: 0.1, orientationLoad: 0.0, continuityLoad: 0.1 },
    E: { fingerLoad: 2.0, gripLoad: 1.5, orientationLoad: 1.0, continuityLoad: 1.2 },
    S: { fingerLoad: 1.5, gripLoad: 1.0, orientationLoad: 0.5, continuityLoad: 0.8 },
  },
};
