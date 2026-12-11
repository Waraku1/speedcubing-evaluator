import type { SubstepMessage, SubstepRequest, SubstepResult } from "@/lib/cfop-solver/substep-types";
import type { GoalRequest } from "@/lib/goal-search/search";

export type GoalWorkerInput = SubstepRequest | { type: "goal"; request: GoalRequest };
export type GoalWorkerCommand =
  | { type: "start"; id: number; input: GoalWorkerInput }
  | { type: "cancel"; id: number };
export type GoalWorkerEvent = { id: number; message: SubstepMessage };

export function goalWorkerClient() {
  let instance: Worker | undefined;
  let nextId = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;

  function dispose() {
    clearTimeout(idle);
    instance?.terminate();
    instance = undefined;
  }

  function start(input: GoalWorkerInput, receive: (message: SubstepMessage) => void, stopped: () => void) {
    const id = ++nextId;
    clearTimeout(idle);
    const worker = instance ?? new Worker(new URL("./substep.worker.ts", import.meta.url), {type: "module"});
    instance = worker;
    const listeners = new AbortController();
    const options = {signal: listeners.signal};
    let cancellation: ReturnType<typeof setTimeout> | undefined;
    let latest: SubstepResult | undefined;
    let active = true;
    function finish() {
      active = false;
      listeners.abort();
      clearTimeout(cancellation);
      idle = setTimeout(dispose, 90_000);
    }
    worker.addEventListener("message", ({data}: MessageEvent<GoalWorkerEvent>) => {
      if (!active || data.id !== id) return;
      const message = data.message.type === "complete" && cancellation
        ? {...data.message, result:{...data.message.result,status:"cancelled" as const,timedOut:false}}
        : data.message;
      if (message.type === "progress") latest = message.result;
      else finish();
      receive(message);
    }, options);
    const workerError = () => {
      if (!active) return;
      finish();
      dispose();
      receive({type:"error", message:"The local search worker could not run."});
    };
    worker.addEventListener("error", workerError, options);
    worker.addEventListener("messageerror", workerError, options);
    try { worker.postMessage({type:"start", id, input} satisfies GoalWorkerCommand); }
    catch (cause) { finish(); dispose(); throw cause; }
    return {
      stop() {
        if (!active) return;
        finish();
        dispose();
      },
      cancel() {
        if (!active || cancellation) return;
        worker.postMessage({type:"cancel", id} satisfies GoalWorkerCommand);
        // A stuck worker cannot keep the interface locked. Keep the most recent
        // independently verified archive if it cannot acknowledge cancellation.
        cancellation = setTimeout(() => {
          if (!active) return;
          finish();
          dispose();
          if (latest) receive({type:"complete", result:{...latest,status:"cancelled",timedOut:false}});
          else stopped();
        }, 300);
      },
    };
  }

  return { start, dispose };
}
