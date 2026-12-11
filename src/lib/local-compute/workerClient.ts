type TransferError = { code: string; message: string };
export type WorkerReply<Result, Progress> =
  | { id: number; progress: Progress }
  | { id: number; result: Result }
  | { id: number; error: TransferError };

export class LocalWorkerError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

type Pending<Result, Progress> = {
  observe?: (update: Progress) => void;
  id: number; resolve: (result: Result) => void; reject: (reason: unknown) => void;
  deadline: ReturnType<typeof setTimeout>;
};

/** One reusable worker per computation family in a tab, with a bounded idle lifetime. */
export function localWorker<Request, Result, Progress = never>(create: () => Worker, durationMs: number) {
  let worker: Worker | undefined;
  let nextId = 0;
  let idle: ReturnType<typeof setTimeout> | undefined;
  let pending: Pending<Result, Progress> | undefined;

  function stop() {
    clearTimeout(idle);
    worker?.terminate();
    worker = undefined;
  }

  function fail(cause: unknown) {
    const current = pending;
    if (current) clearTimeout(current.deadline);
    pending = undefined;
    stop();
    current?.reject(cause);
  }

  return (request: Request, observe?: (update: Progress) => void) => {
    const id = ++nextId;
    clearTimeout(idle);
    const result = new Promise<Result>((resolve, reject) => {
      if (pending) { reject(new LocalWorkerError("SOLVER_UNAVAILABLE", "A local worker is already busy.")); return; }
      try {
        if (!worker) {
          const instance = create();
          worker = instance;
          instance.onmessage = ({ data }: MessageEvent<WorkerReply<Result, Progress>>) => {
            if (worker !== instance || pending?.id !== data.id) return;
            if ("progress" in data) { pending.observe?.(data.progress); return; }
            const job = pending;
            pending = undefined;
            clearTimeout(job.deadline);
            idle = setTimeout(stop, 90_000);
            if ("error" in data) job.reject(new LocalWorkerError(data.error.code, data.error.message));
            else job.resolve(data.result);
          };
          instance.onerror = () => {
            if (worker === instance) fail(new LocalWorkerError("SOLVER_UNAVAILABLE", "The browser worker could not run."));
          };
          instance.addEventListener("messageerror", () => {
            if (worker === instance) fail(new LocalWorkerError("SOLVER_UNAVAILABLE", "The worker message could not be decoded."));
          });
        }
        const deadline = setTimeout(() => fail(new LocalWorkerError("SOLVER_TIMEOUT", "The browser computation timed out.")), durationMs);
        pending = { id, resolve, reject, deadline, observe };
        worker.postMessage({ id, request });
      } catch (cause) {
        fail(cause);
        reject(cause);
      }
    });
    return {
      result,
      cancel: () => {
        if (pending?.id === id) fail(new DOMException("Browser computation cancelled", "AbortError"));
      },
    };
  };
}
