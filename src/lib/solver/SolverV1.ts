import { CubeJsSolverV1 } from "./cubeJsSolverV1";
import { SolverComputationV1, type SolverV1Dependencies } from "./SolverComputationV1";

export type { SolverV1Dependencies } from "./SolverComputationV1";

export class SolverV1 extends SolverComputationV1 {
  constructor(dependencies: SolverV1Dependencies = {}) {
    super({ ...dependencies, engine: dependencies.engine ?? new CubeJsSolverV1() },
      "node-worker:max=2;queue=8;deadlineMs=8000;cache=500;ttlMs=1800000");
  }
}

export const solverV1 = new SolverV1();
