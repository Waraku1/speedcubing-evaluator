import { searchSubstep } from "@/lib/cfop-solver/substep-search";
import type { SubstepMessage, SubstepRequest } from "@/lib/cfop-solver/substep-types";

function send(message: SubstepMessage) {
  self.postMessage(message);
}

self.onmessage = ({ data }: MessageEvent<SubstepRequest>) => {
  try {
    const result = searchSubstep(data, progress => send({ type: "progress", result: progress }));
    send({ type: "complete", result });
  } catch (cause) {
    send({ type: "error", message: cause instanceof Error ? cause.message : "探索に失敗しました。" });
  }
};
