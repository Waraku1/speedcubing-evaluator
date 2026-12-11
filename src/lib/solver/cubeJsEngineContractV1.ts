import type { SolverEngineV1 } from "../../types/solver-v1";

export const CUBE_JS_ENGINE_V1: SolverEngineV1 = Object.freeze({
  id: "cubejs",
  version: "1.3.2",
  adapterVersion: "1.0",
});

export interface CubeSolverEngineV1Port {
  solve(facelets: string, signal?: AbortSignal): Promise<unknown>;
  close(): Promise<void>;
}
