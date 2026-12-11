import { EvaluatorPipeline } from "../evaluator/pipeline/EvaluatorPipeline";
import { solverV1 } from "../solver/SolverV1";
import { verifySolutionV1 } from "../solver/solutionVerifierV1";
import { SolutionTraceBuilderV1 } from "./SolutionTraceBuilderV1";
import { AtomicDemandStopComputationV1, type AtomicDemandStopDependenciesV1 } from "./AtomicDemandStopComputationV1";

export type { AtomicDemandStopDependenciesV1, SolverV1Port, SolutionTraceBuilderV1Port, EvaluatorPipelineV1Port } from "./AtomicDemandStopComputationV1";

const REQUIRED_HEAD_BUILD_COMMIT = "4a37bd23c3155c8cff1d4c71ec2f80d0e7c85a94";

function defaultBuildCommit(): string {
  for (const candidate of [process.env.VERCEL_GIT_COMMIT_SHA, process.env.GIT_COMMIT_SHA]) {
    if (typeof candidate === "string" && /^[0-9a-f]{40}$/i.test(candidate)) return candidate.toLowerCase();
  }
  return REQUIRED_HEAD_BUILD_COMMIT;
}

export class AtomicDemandStopServiceV1 extends AtomicDemandStopComputationV1 {
  constructor(dependencies: Partial<AtomicDemandStopDependenciesV1> = {}) {
    super({
      solver: solverV1, verifier: verifySolutionV1, traceBuilder: new SolutionTraceBuilderV1(),
      evaluatorPipeline: new EvaluatorPipeline(), buildCommit: defaultBuildCommit(), ...dependencies,
    });
  }
}

export const atomicDemandStopServiceV1 = new AtomicDemandStopServiceV1();
