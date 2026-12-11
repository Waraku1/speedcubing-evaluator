import { cfopServiceV1 } from "../integration/CFOPServiceV1";
import { CFOPAlternativesServiceV1, publicAlternative } from "../integration/CFOPAlternativesServiceV1";
import { CFOPV1Error } from "../integration/cfopErrorsV1";
import { solveCFOPAlternativesFromState, verifyStateSolveResult } from "../cfop-solver/cfop-solver";
import type { ComputeCFOPRequest } from "./cfopClient";

self.onmessage = ({data: {id, request}}: MessageEvent<{id: number; request: ComputeCFOPRequest}>) => {
  try {
    const result = request.kind === "single" ? cfopServiceV1.execute(request.payload) : new CFOPAlternativesServiceV1({
      backend: { verify: verifyStateSolveResult, solve: (facelets, limit) =>
        solveCFOPAlternativesFromState(facelets, limit, (candidate, ordinal) => {
          self.postMessage({id, progress: publicAlternative(candidate, ordinal)});
        }) },
    }).execute(request.payload);
    self.postMessage({id, result});
  } catch (cause) {
    self.postMessage({id, error: {
      code: cause instanceof CFOPV1Error ? cause.code : "CFOP_UNAVAILABLE",
      message: cause instanceof Error ? cause.message : "Local CFOP computation failed.",
    }});
  }
};
