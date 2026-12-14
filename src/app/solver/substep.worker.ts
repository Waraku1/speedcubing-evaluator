import { searchGoalSteps } from "@/lib/goal-search/search";
import { searchSubstepSteps } from "@/lib/cfop-solver/substep-search";
import type { SubstepMessage, SubstepResult } from "@/lib/cfop-solver/substep-types";
import type { GoalWorkerCommand, GoalWorkerEvent } from "./goalWorkerClient";

let active: { id: number; cancelled: boolean } | undefined;
const turns = new MessageChannel();
let continuation: (() => void) | undefined;
turns.port1.onmessage = () => { const next = continuation; continuation = undefined; next?.(); };
function yieldToWorkerEvents() {
  return new Promise<void>(resolve => { continuation = resolve; turns.port2.postMessage(null); });
}

self.onmessage = async ({ data }: MessageEvent<GoalWorkerCommand>) => {
  if (data.type === "cancel") {
    if (active?.id === data.id) active.cancelled = true;
    return;
  }
  if (active) return;
  const job = {id: data.id, cancelled: false};
  const send = (message: SubstepMessage) => self.postMessage({id: job.id, message} satisfies GoalWorkerEvent);
  const progress = (result: SubstepResult) => send({ type: "progress", result });
  const {input} = data;
  active = job;
  try {
    const search = "type" in input ? searchGoalSteps(input.request, progress, () => job.cancelled)
      : searchSubstepSteps(input, progress, () => job.cancelled);
    let next = search.next();
    while (!next.done) {
      // Yield to messages without a timer penalty for every search batch.
      await yieldToWorkerEvents();
      next = search.next();
    }
    send({ type: "complete", result: next.value });
  } catch (cause) {
    send({ type: "error", message: cause instanceof Error ? cause.message : "Local search failed." });
  } finally { active = undefined; }
};
