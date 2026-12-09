import { searchGoalSteps, type GoalRequest } from "@/lib/goal-search/search";
import { searchSubstepSteps } from "@/lib/cfop-solver/substep-search";
import type { SubstepMessage, SubstepWorkerRequest } from "@/lib/cfop-solver/substep-types";

function send(message: SubstepMessage) {
  self.postMessage(message);
}

let cancelled = false;

self.onmessage = async ({ data }: MessageEvent<SubstepWorkerRequest | { type: "goal"; request: GoalRequest }>) => {
  if ("type" in data && data.type === "cancel") {
    cancelled = true;
    return;
  }
  try {
    cancelled = false;
    const progress = (result: import("@/lib/cfop-solver/substep-types").SubstepResult) => send({ type: "progress", result });
    const search = "type" in data ? searchGoalSteps(data.request, progress, () => cancelled)
      : searchSubstepSteps(data, progress, () => cancelled);
    let next = search.next();
    while (!next.done) {
      // Let cancel messages run without losing the archive held by the worker.
      await new Promise(resolve => setTimeout(resolve, 0));
      next = search.next();
    }
    send({ type: "complete", result: next.value });
  } catch (cause) {
    send({ type: "error", message: cause instanceof Error ? cause.message : "探索に失敗しました。" });
  }
};
