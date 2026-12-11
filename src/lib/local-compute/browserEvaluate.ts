import Cube from "cubejs";
import { AtomicDemandStopComputationV1 } from "../integration/AtomicDemandStopComputationV1";
import { SolutionTraceBuilderV1 } from "../integration/SolutionTraceBuilderV1";
import { EvaluatorPipeline } from "../evaluator/pipeline/EvaluatorPipeline";
import { verifySolutionV1 } from "../solver/solutionVerifierV1";
import { SolverComputationV1 } from "../solver/SolverComputationV1";

export function browserEvaluator(buildCommit: string, now = () => performance.now()) {
  let initialized = false;
  let initializationMs = 0;
  const solver = new SolverComputationV1({
    now,
    engine: {
      async solve(facelets) {
        if (!initialized) {
          const started = now();
          Cube.initSolver();
          initializationMs = now() - started;
          initialized = true;
        }
        return Cube.fromString(facelets).solve();
      },
      async close() {},
    },
  }, "browser-worker:engine=cubejs;cache=500;ttlMs=1800000");
  const evaluation = new AtomicDemandStopComputationV1({
    solver, verifier: verifySolutionV1, traceBuilder: new SolutionTraceBuilderV1(),
    evaluatorPipeline: new EvaluatorPipeline(), buildCommit,
  });
  return { evaluation, initializationMs: () => initializationMs };
}
