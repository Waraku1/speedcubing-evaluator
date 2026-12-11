import summary from "./benchmark-summary.json";

const repository = "https://github.com/Waraku1/speedcubing-evaluator";
const commit = summary.identity.artifacts;

export const benchmarkLinks = {
  source: `${repository}/commit/${summary.identity.source}`,
  commit: `${repository}/commit/${commit}`,
  protocol: `${repository}/blob/${commit}/docs/benchmark-protocol-v1.md`,
  results: `${repository}/blob/${commit}/docs/benchmark-results-v1.md`,
  artifacts: `${repository}/tree/${commit}/benchmark/aes-v1`,
  browser: `${repository}/blob/${commit}/benchmark/aes-v1/results/browser.json`,
  solver: `${repository}/blob/${commit}/docs/multi-method-solver-v1.md`,
  execution: `${repository}/blob/${commit}/docs/experimental-execution-v2.1.md`,
} as const;
