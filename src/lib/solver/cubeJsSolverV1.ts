import type { CubeSolverEngineV1Port } from "./cubeJsEngineContractV1";
import {
  CubeJsWorkerPoolV1,
  type CubeJsWorkerPoolStatsV1,
} from "./cubeJsWorkerPoolV1";

export { CUBE_JS_ENGINE_V1 } from "./cubeJsEngineContractV1";
export type { CubeSolverEngineV1Port } from "./cubeJsEngineContractV1";

export class CubeJsSolverV1 implements CubeSolverEngineV1Port {
  constructor(
    private readonly workerPool = new CubeJsWorkerPoolV1()
  ) {}

  solve(facelets: string, signal?: AbortSignal): Promise<unknown> {
    return this.workerPool.solve(facelets, signal);
  }

  stats(): CubeJsWorkerPoolStatsV1 {
    return this.workerPool.stats();
  }

  close(): Promise<void> {
    return this.workerPool.close();
  }
}
