import type { ExecutionMove } from "../cube/executionNotation";
import type { ExecutionTechniqueV1 } from "./contracts";

function technique(
  id: string,
  family: string,
  requiredGrip: ExecutionTechniqueV1["requiredGrip"],
  resultingGrip: ExecutionTechniqueV1["resultingGrip"],
  actingHand: ExecutionTechniqueV1["actingHand"],
  fingers: ExecutionTechniqueV1["fingers"],
  assumption: string,
  preparationOnGripEntry: string | null = null,
): ExecutionTechniqueV1 {
  return {
    id, compatibleMoves: [family, family + "'", family + "2"] as ExecutionMove[], requiredGrip, resultingGrip,
    actingHand, fingers, preparationOnGripEntry, frameChange: "verified-playback", evidence: "MODEL_ASSUMPTION", assumption,
  };
}

// Abstract demonstrations. Finger assignments and grip transitions are
// proposed hypotheses, shared by the quarter, inverse and half-turn tokens.
export const TECHNIQUES_V1: readonly ExecutionTechniqueV1[] = [
  technique("u-right-flick", "U", "left-anchor", "left-anchor", "right", ["R_INDEX"], "Right index flick with a left-side supporting hold."),
  technique("u-left-flick", "U", "right-anchor", "right-anchor", "left", ["L_INDEX"], "Left index flick with a right-side supporting hold."),
  technique("r-right-drive", "R", "left-anchor", "left-anchor", "right", ["R_THUMB", "R_MIDDLE"], "Right-hand side drive with two modeled participation cues."),
  technique("r-left-assist", "R", "right-anchor", "right-anchor", "left", ["L_INDEX"], "Left-assisted side turn with a right-side supporting hold."),
  technique("f-right-access", "F", "front-ready", "left-anchor", "right", ["R_INDEX"], "Right-index front turn from a front-ready hold.", "Set up front access."),
  technique("f-left-access", "F", "front-ready", "right-anchor", "left", ["L_INDEX"], "Left-index front turn from a front-ready hold.", "Set up front access."),
  technique("l-left-drive", "L", "right-anchor", "right-anchor", "left", ["L_THUMB", "L_MIDDLE"], "Left-hand side drive with two modeled participation cues."),
  technique("m-right-flick", "M", "left-anchor", "left-anchor", "right", ["R_MIDDLE"], "Hypothetical right-middle slice action; contact locations are unspecified."),
  technique("rw-right-drive", "Rw", "wide-support", "left-anchor", "right", ["R_INDEX", "R_MIDDLE"], "One independent wide action with two modeled participation cues.", "Set up wide-turn support."),
  technique("lw-left-drive", "Lw", "wide-support", "right-anchor", "left", ["L_INDEX", "L_MIDDLE"], "One independent wide action with two modeled participation cues.", "Set up wide-turn support."),
  technique("x-bilateral", "x", "rotation-support", "neutral", "both", ["L_INDEX", "R_INDEX"], "Bilateral whole-cube action with abstract participation cues.", "Set up a whole-cube rotation."),
  technique("y-bilateral", "y", "rotation-support", "neutral", "both", ["L_INDEX", "R_INDEX"], "Bilateral whole-cube action with abstract participation cues.", "Set up a whole-cube rotation."),
  technique("z-bilateral", "z", "rotation-support", "neutral", "both", null, "Abstract bilateral rotation with unknown finger assignments.", "Set up a whole-cube rotation."),
];

const byMove = new Map<ExecutionMove, ExecutionTechniqueV1[]>();
for (const entry of TECHNIQUES_V1) {
  for (const move of entry.compatibleMoves) {
    const matching = byMove.get(move) ?? [];
    matching.push(entry);
    byMove.set(move, matching);
  }
}

export function compatibleTechniques(move: ExecutionMove): readonly ExecutionTechniqueV1[] {
  return byMove.get(move) ?? [];
}
