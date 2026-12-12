import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { SCANNER_MODEL_V1 } from "../src/lib/release/scannerAsset";
import { verifyScannerModel } from "../src/lib/release/scannerAssetVerification";

const modelRevision = "844233fa1b890c0dc5b80eb2079a9e816b06c565";
const modelPath = "public" + SCANNER_MODEL_V1.url;

function stageModel([source, ...extra]: string[]) {
  if (extra.length > 0) throw new Error("Usage: pnpm scanner:stage [path-to-model]");
  const repo = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
  const model = source ? readFileSync(source) : execFileSync("git", ["show", `${modelRevision}:${modelPath}`], {
    cwd: repo,
    maxBuffer: 2 * SCANNER_MODEL_V1.bytes,
  });

  verifyScannerModel(model);
  const destination = resolve(repo, modelPath);
  mkdirSync(dirname(destination), { recursive: true });
  try {
    writeFileSync(destination, model, { flag: "wx" });
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
    verifyScannerModel(readFileSync(destination));
  }
  console.log(`Verified Scanner model at ${modelPath} (${SCANNER_MODEL_V1.bytes} bytes, SHA-256 ${SCANNER_MODEL_V1.sha256})`);
}

try {
  stageModel(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
