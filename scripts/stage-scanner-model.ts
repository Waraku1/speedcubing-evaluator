import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { SCANNER_MODEL_V1 } from "../src/lib/release/scannerAsset";
import { verifyScannerModel } from "../src/lib/release/scannerAssetVerification";

const modelPath = "public" + SCANNER_MODEL_V1.url;

function stageModel([source, ...extra]: string[]) {
  if (!source || extra.length > 0) {
    throw new Error("Usage: pnpm scanner:stage <lawfully-obtained-local-model-file>");
  }
  const bytes = readFileSync(source);
  const model = source.endsWith(".gz")
    ? gunzipSync(bytes, { maxOutputLength: SCANNER_MODEL_V1.bytes })
    : bytes;
  verifyScannerModel(model);
  const destination = resolve(fileURLToPath(new URL("..", import.meta.url)), modelPath);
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
